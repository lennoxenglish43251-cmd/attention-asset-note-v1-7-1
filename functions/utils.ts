
// Add Cloudflare D1 types since they are missing in this context
export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  dump(): Promise<ArrayBuffer>;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec<T = unknown>(query: string): Promise<D1Result<T>>;
}

export interface D1PreparedStatement {
  bind(...values: any[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
  raw<T = unknown>(): Promise<T[]>;
}

export interface D1Result<T = unknown> {
  success: boolean;
  error?: string;
  results?: T[];
  meta: any;
}

export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
}

// Native Web Crypto API helpers for Serverless environment
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// 1. JWT Implementation (Native HMAC SHA-256)
async function importKey(secret: string) {
  // Defensive: ensure secret is a string
  const keyData = textEncoder.encode(secret || 'default_secret_fallback');
  return await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

// ROBUST Base64URL Logic
function base64UrlEncode(data: Uint8Array): string {
  let str = "";
  for (let i = 0; i < data.length; i += 32768) {
      str += String.fromCharCode(...data.subarray(i, i + 32768));
  }
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str: string): Uint8Array {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function signJwt(payload: any, secret: string): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64UrlEncode(textEncoder.encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(textEncoder.encode(JSON.stringify(payload)));
  
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(`${encodedHeader}.${encodedPayload}`)
  );
  
  const encodedSignature = base64UrlEncode(new Uint8Array(signature));
  return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
}

export async function verifyJwt(token: string, secret: string): Promise<any | null> {
  try {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;

    const key = await importKey(secret);
    const sigUint8 = base64UrlDecode(signature);

    // Verify signature
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigUint8 as any, // TypeScript workaround for Cloudflare Workers types
      textEncoder.encode(`${header}.${payload}`)
    );

    if (!isValid) return null;

    // Decode Payload
    const payloadBytes = base64UrlDecode(payload);
    const payloadJson = textDecoder.decode(payloadBytes);
    const decoded = JSON.parse(payloadJson);
    
    // Check Expiration (Allow 60s clock skew)
    if (decoded.exp && (Date.now() / 1000) > (decoded.exp + 60)) {
        return null;
    }
    
    return decoded;
  } catch (e) {
    console.error("JWT Verify Error:", e);
    return null;
  }
}

// 2. Server-Side Hashing
export async function serverSideHash(clientHash: string, salt: string): Promise<string> {
  const data = textEncoder.encode(clientHash + salt);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function generateSalt(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array).map(b => b.toString(16).padStart(2, '0')).join('');
}

// 3. Types
export interface PagesFunction<Env = any, Params extends string = any, Data extends Record<string, unknown> = Record<string, unknown>> {
    (context: EventContext<Env, Params, Data>): Promise<Response>;
}

interface EventContext<Env, Params, Data> {
    request: Request;
    functionPath: string;
    waitUntil: (promise: Promise<any>) => void;
    next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
    env: Env;
    params: Params;
    data: Data;
}
