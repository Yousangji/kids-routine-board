/// <reference lib="webworker" />
import { NetworkOnly, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/**
 * Keeps the page shell, scripts, styles and pictures on the device so the board opens without a network.
 *
 * - `/api/*` is never stored: calendar and history are private and must always be live.
 * - A new build is downloaded in the background and waits (no skipWaiting). It takes over the next time the
 *   app is opened, after every open window is closed, so the page never changes under the child.
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname.startsWith("/api/"),
      handler: new NetworkOnly(),
    },
  ],
});

serwist.addEventListeners();
