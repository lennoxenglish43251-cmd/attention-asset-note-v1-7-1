
import { Env, verifyJwt, PagesFunction } from '../utils';

export const onRequest: PagesFunction<Env> = async (context) => {
    const { request, env } = context;

    // 0. Handle Preflight / OPTIONS
    if (request.method === "OPTIONS") {
        return new Response(null, {
            headers: {
                "Access-Control-Allow-Origin": request.headers.get("Origin") || "*",
                "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Credentials": "true"
            }
        });
    }
    
    // 1. Auth Middleware
    const cookieHeader = request.headers.get("Cookie");
    const token = cookieHeader?.match(/(?:^|;)\s*auth_token=([^;]*)/)?.[1];

    if (!token) {
        return new Response(JSON.stringify({ error: "Missing Token" }), { 
            status: 401,
            headers: { "Content-Type": "application/json" } 
        });
    }
    
    const payload = await verifyJwt(token, env.JWT_SECRET);
    if (!payload) {
        return new Response(JSON.stringify({ error: "Invalid Token" }), { 
            status: 401,
            headers: { "Content-Type": "application/json" }
        });
    }
    
    const userId = payload.sub;

    try {
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS backups (user_id TEXT PRIMARY KEY, data TEXT, updated_at INTEGER, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)`).run();
    } catch(e) {}

    // 2. GET (Pull)
    if (request.method === 'GET') {
        const row = await env.DB.prepare("SELECT data, updated_at FROM backups WHERE user_id = ?")
            .bind(userId)
            .first<{ data: string, updated_at: number }>();
            
        if (!row || !row.data) return new Response(null, { status: 404 });
        
        return new Response(JSON.stringify({
            data: JSON.parse(row.data),
            serverTimestamp: row.updated_at
        }), { headers: { "Content-Type": "application/json" } });
    }

    // 3. POST (Push) with CAS (Compare-And-Swap)
    if (request.method === 'POST') {
        const { data, timestamp, lastKnownServerTimestamp, force } = await request.json() as { 
            data: any, 
            timestamp: number, 
            lastKnownServerTimestamp?: number,
            force?: boolean 
        };
        
        const now = Date.now();

        // CAS LOGIC:
        // If not force push, we must check if server data has changed since client last pulled.
        if (!force) {
            const currentRow = await env.DB.prepare("SELECT updated_at FROM backups WHERE user_id = ?").bind(userId).first<{ updated_at: number }>();
            
            // If server has data, and that data is NEWER than what the client thinks it is
            // currentRow.updated_at might be null if no record exists yet
            if (currentRow && currentRow.updated_at) {
                // If client didn't send a timestamp, assume they are blind -> Conflict
                // Or if client's timestamp is older than server's -> Conflict
                const clientKnowledge = lastKnownServerTimestamp || 0;
                
                if (currentRow.updated_at > clientKnowledge) {
                    return new Response(JSON.stringify({ 
                        error: "CONFLICT", 
                        serverTimestamp: currentRow.updated_at,
                        message: "Server data has changed. Please pull and merge again."
                    }), { 
                        status: 409, 
                        headers: { "Content-Type": "application/json" } 
                    });
                }
            }
        }
        
        await env.DB.prepare(`
            INSERT INTO backups (user_id, data, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        `).bind(userId, JSON.stringify(data), now).run();
        
        return new Response(JSON.stringify({ success: true, timestamp: now }));
    }

    return new Response("Method not allowed", { status: 405 });
}
