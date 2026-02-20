
import { Env, verifyJwt, PagesFunction } from '../../utils';

export const onRequestGet: PagesFunction<Env> = async (context) => {
    const { request, env } = context;
    const cookie = request.headers.get("Cookie");
    
    // Robust extraction matching login/sync
    const token = cookie?.match(/(?:^|;)\s*auth_token=([^;]*)/)?.[1];

    if (!token) {
        return new Response(null, { status: 401 });
    }

    const payload = await verifyJwt(token, env.JWT_SECRET);
    if (!payload) {
        // Clear invalid cookie
        const headers = new Headers();
        headers.append("Set-Cookie", `auth_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
        return new Response(null, { status: 401, headers });
    }

    // Optional: Check if user still exists in DB
    const user = await env.DB.prepare("SELECT id, username FROM users WHERE id = ?").bind(payload.sub).first();
    if (!user) {
         const headers = new Headers();
         headers.append("Set-Cookie", `auth_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
         return new Response(null, { status: 401, headers });
    }

    return new Response(JSON.stringify({ user }), {
        headers: { "Content-Type": "application/json" }
    });
}
