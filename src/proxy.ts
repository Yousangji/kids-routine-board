import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { errorEnvelope } from "@/lib/api/response";
import { EnvError, loadAuthEnv, type AuthEnv } from "@/lib/env";

const OPEN_PATHS = new Set(["/api/unlock"]);

function reject(status: number, code: string): NextResponse {
  return NextResponse.json(errorEnvelope({ code }), { status, headers: { "Cache-Control": "private, no-store" } });
}

function authEnv(): AuthEnv | null {
  try {
    return loadAuthEnv();
  } catch (error) {
    if (error instanceof EnvError) console.error(`[proxy] ${error.message}`);
    else console.error("[proxy] could not read the auth environment");
    return null;
  }
}

/**
 * The one place the cookie is checked. Every /api route except /api/unlock needs a valid session cookie.
 * Page files stay public; only data is protected.
 */
export function proxy(request: NextRequest): NextResponse {
  if (OPEN_PATHS.has(request.nextUrl.pathname)) return NextResponse.next();
  const env = authEnv();
  if (!env) return reject(500, "server_misconfigured");
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, Date.now(), env) ? NextResponse.next() : reject(401, "unauthorized");
}

export const config = { matcher: ["/api/:path*"] };
