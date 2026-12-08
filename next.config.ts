import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Inline scripts are allowed because Next.js emits them and a per-request nonce would force every
 * page to be rendered dynamically, which the offline shell cannot use. Everything else stays on 'self'.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // blob: is a photo chosen for a word card, shown from this device before the server has it.
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // The browser sends a voice or video straight to the Drive upload session, which lives on googleapis.com.
  "connect-src 'self' https://www.googleapis.com",
  // The player reads /api/diary/media/<id> (same origin); blob: is the local preview of a recording.
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // The microphone is for dictating the reading note, on this origin only.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
];

const commit = process.env.VERCEL_GIT_COMMIT_SHA;
/** Changes with every build, so the service worker re-downloads the pages it keeps. */
const buildRevision = commit ?? randomUUID();

/**
 * Passing additionalPrecacheEntries replaces Serwist's own scan of public/, so the pictures and icons
 * are listed here, each with a hash of its content as revision. Documentation files are not needed offline.
 */
function publicFileEntries(): { url: string; revision: string }[] {
  const root = join(process.cwd(), "public");
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((name) => name.split("\\").join("/"))
    .filter((name) => statSync(join(root, name)).isFile())
    .filter((name) => !/^(sw\.js|swe-worker-.*|.*\.map|.*\.md)$/.test(name.split("/").at(-1) ?? ""))
    .map((name) => ({
      url: `/${name}`,
      revision: createHash("md5").update(readFileSync(join(root, name))).digest("hex"),
    }));
}

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: isDev,
  // A new build must never reload the page under a child's fingers; it applies on the next open.
  reloadOnOnline: false,
  cacheOnNavigation: false,
  additionalPrecacheEntries: [
    { url: "/", revision: buildRevision },
    { url: "/unlock", revision: buildRevision },
    { url: "/manifest.webmanifest", revision: buildRevision },
    ...publicFileEntries(),
  ],
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  env: {
    NEXT_PUBLIC_BUILD_VERSION: commit?.slice(0, 7) ?? `local-${new Date().toISOString().slice(0, 16)}`,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSerwist(nextConfig);
