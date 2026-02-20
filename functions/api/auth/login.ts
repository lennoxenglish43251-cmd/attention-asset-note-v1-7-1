
import { Env, serverSideHash, signJwt, PagesFunction } from '../../utils';

export const onRequestPost: PagesFunction<Env> = async (context) => {
    const { request, env } = context;
    try {
        const { username, passwordHash } = await request.json() as any;

        const user = await env.DB.prepare("SELECT * FROM users WHERE username = ?")
            .bind(username)
            .first<{ id: string, username: string, salt: string, password_hash: string }>();
        
        if (!user) {
            return new Response("Invalid credentials", { status: 401 });
        }

        const calculatedHash = await serverSideHash(passwordHash, user.salt);
        if (calculatedHash !== user.password_hash) {
            return new Response("Invalid credentials", { status: 401 });
        }

        const token = await signJwt({ sub: user.id, name: user.username, exp: Math.floor(Date.now()/1000) + (7 * 24 * 60 * 60) }, env.JWT_SECRET);

        const url = new URL(request.url);
        const isSecure = url.protocol === 'https:';
        const secureFlag = isSecure ? 'Secure;' : '';
        
        // CRITICAL FIX: Use Headers object correctly.
        const headers = new Headers();
        headers.set("Set-Cookie", `auth_token=${token}; HttpOnly; ${secureFlag} SameSite=Lax; Path=/; Max-Age=604800`);
        headers.set("Content-Type", "application/json");

        return new Response(JSON.stringify({ success: true, user: { id: user.id, username: user.username } }), {
            headers
        });

    } catch (e: any) {
        return new Response(e.message, { status: 500 });
    }
}
