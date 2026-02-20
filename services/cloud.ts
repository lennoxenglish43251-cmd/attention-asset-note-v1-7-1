
// Client-Side CPU Offloading Logic

// 1. Client-Side Hash (PBKDF2)
export async function clientSideHash(password: string, username: string): Promise<string> {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveBits", "deriveKey"]
    );

    const salt = encoder.encode(username.toLowerCase() + "_chronos_client_salt");
    
    const key = await crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: salt,
            iterations: 100000, // High iteration count for client-side security
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
    );

    // Export key as hex string
    const exported = await crypto.subtle.exportKey("raw", key);
    return Array.from(new Uint8Array(exported)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// 2. API Helper
async function apiRequest(endpoint: string, method: string, body?: any) {
    const res = await fetch(`/api${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'include' // Ensure cookies are sent
    });
    
    // CRITICAL: Handle 409 Conflict gracefully so the UI can catch it
    if (res.status === 409) {
        const errData = await res.json();
        return { error: 'CONFLICT', serverTimestamp: errData.serverTimestamp };
    }

    if (!res.ok) {
        if (res.status === 401) {
             throw new Error("UNAUTHORIZED");
        }
        const text = await res.text();
        throw new Error(text || `Request failed: ${res.status}`);
    }
    return res.headers.get("Content-Type")?.includes("json") ? res.json() : res.text();
}

export const cloud = {
    register: async (username: string, passwordHash: string) => {
        return apiRequest('/auth/register', 'POST', { username, passwordHash });
    },
    login: async (username: string, passwordHash: string) => {
        return apiRequest('/auth/login', 'POST', { username, passwordHash });
    },
    logout: async () => {
        return apiRequest('/auth/logout', 'POST');
    },
    me: async () => {
        try {
            // Anti-cache for auth check
            return await apiRequest(`/auth/me?_t=${Date.now()}`, 'GET');
        } catch (e) {
            return null; // Not logged in
        }
    },
    // UPDATED: Now accepts lastKnownServerTimestamp for CAS and force flag
    syncPush: async (data: any, timestamp: number, lastKnownServerTimestamp?: number, force: boolean = false) => {
        return apiRequest('/sync', 'POST', { data, timestamp, lastKnownServerTimestamp, force });
    },
    syncPull: async () => {
        // 1. Explicitly include credentials (Cookies)
        // 2. Add timestamp query param to bust browser cache
        // 3. Add cache: 'no-store' directive
        const res = await fetch(`/api/sync?_t=${Date.now()}`, { 
            credentials: 'include',
            cache: 'no-store',
            headers: {
                'Pragma': 'no-cache',
                'Cache-Control': 'no-cache'
            }
        });
        
        if (res.status === 404) return null; // No backup yet
        if (res.status === 401) throw new Error("UNAUTHORIZED");
        if (!res.ok) throw new Error("Sync pull failed");
        return res.json(); // Returns { data: ..., serverTimestamp: ... }
    }
};
