
import { Env, generateSalt, serverSideHash, signJwt, PagesFunction } from '../../utils';

export const onRequestPost: PagesFunction<Env> = async (context) => {
    const { request, env } = context;
    
    try {
        // Init DB if not exists (Lazy init)
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT, salt TEXT, created_at INTEGER)`).run();
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS backups (user_id TEXT PRIMARY KEY, data TEXT, updated_at INTEGER, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)`).run();

        const { username, passwordHash } = await request.json() as any;

        if (!username || !passwordHash) {
            return new Response("Missing fields", { status: 400 });
        }

        const existing = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(username).first();
        if (existing) {
            return new Response("Username taken", { status: 409 });
        }

        const userId = crypto.randomUUID();
        const salt = generateSalt();
        const storedHash = await serverSideHash(passwordHash, salt);
        const now = Date.now();

        await env.DB.prepare(
            "INSERT INTO users (id, username, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)"
        ).bind(userId, username, storedHash, salt, now).run();

        const token = await signJwt({ sub: userId, name: username, exp: Math.floor(Date.now()/1000) + (7 * 24 * 60 * 60) }, env.JWT_SECRET);

        const url = new URL(request.url);
        const isSecure = url.protocol === 'https:';
        const secureFlag = isSecure ? 'Secure;' : '';

        // CRITICAL FIX: Use Headers object correctly.
        const headers = new Headers();
        headers.set("Set-Cookie", `auth_token=${token}; HttpOnly; ${secureFlag} SameSite=Lax; Path=/; Max-Age=604800`);
        headers.set("Content-Type", "application/json");

        return new Response(JSON.stringify({ success: true, user: { id: userId, username } }), {
            headers
        });

    } catch (e: any) {
        return new Response(e.message, { status: 500 });
    }
}
