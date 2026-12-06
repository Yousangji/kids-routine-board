import { jsonError } from "@/lib/api/response";
import { upstreamFailure } from "@/lib/api/upstreamFailure";
import { EnvError, loadDriveEnv } from "@/lib/env";
import { driveTokenProvider, type DriveDeps } from "./driveClient";

/** The Drive settings as call dependencies, or null when the feature is off (none set, or a partial set, which is logged by name). */
export function getDriveDeps(): DriveDeps | null {
  try {
    const env = loadDriveEnv();
    return env ? { getAccessToken: driveTokenProvider(env), folderId: env.folderId } : null;
  } catch (error) {
    if (error instanceof EnvError) console.error(`[drive] ${error.message}`);
    return null;
  }
}

/** 503 for a route called while the feature is off. The body carries a reason code only. */
export const driveNotConfigured = (): Response => jsonError(503, { code: "drive_not_configured" });

/**
 * Runs a route that needs Drive: answers 503 when it is off, and turns a failed Drive call into the 502 envelope
 * (reason code only; the real error goes to the log by code, never with a token or file id).
 */
export async function withDrive(run: (drive: DriveDeps) => Promise<Response>, fallbackCode: string): Promise<Response> {
  const drive = getDriveDeps();
  if (!drive) return driveNotConfigured();
  try {
    return await run(drive);
  } catch (error) {
    return upstreamFailure(error, fallbackCode);
  }
}
