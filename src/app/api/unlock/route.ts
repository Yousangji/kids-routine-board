import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { unlockBodySchema } from "@/lib/api/schemas";
import { isSecureRequest, sessionCookieHeader } from "@/lib/auth/cookie";
import { createSessionToken, isPassphraseValid } from "@/lib/auth/session";
import { EnvError, loadAuthEnv } from "@/lib/env";

/** Wrong guesses are answered slowly. There is no attempt limit, by design. */
const WRONG_GUESS_DELAY_MS = 1000;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function POST(request: Request): Promise<Response> {
  const body = unlockBodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError(400, { code: "invalid_body" });

  try {
    const env = loadAuthEnv();
    if (!isPassphraseValid(body.data.passphrase, env)) {
      await pause(WRONG_GUESS_DELAY_MS);
      return jsonError(401, { code: "wrong_passphrase" });
    }
    const response = jsonOk({ unlocked: true });
    response.headers.append("Set-Cookie", sessionCookieHeader(createSessionToken(Date.now(), env), isSecureRequest(request)));
    return response;
  } catch (error) {
    return failure(500, error instanceof EnvError ? "server_misconfigured" : "unlock_failed", error);
  }
}
