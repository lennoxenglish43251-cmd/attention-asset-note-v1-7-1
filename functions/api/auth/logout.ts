
import { Env, PagesFunction } from '../../utils';

export const onRequestPost: PagesFunction<Env> = async () => {
    // CRITICAL FIX: Use Headers object correctly.
    const headers = new Headers();
    headers.set("Set-Cookie", `auth_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    headers.set("Content-Type", "application/json");
    
    return new Response(JSON.stringify({ success: true }), { 
        headers
    });
}
