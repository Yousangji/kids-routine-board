"use client";

import dynamic from "next/dynamic";

/**
 * The board depends on the device clock and IndexedDB, so it renders on the device only.
 * The server sends a shell that the service worker can keep for offline starts.
 */
const BoardApp = dynamic(() => import("./BoardApp").then((module) => module.BoardApp), {
  ssr: false,
  loading: () => (
    <div className="app__loading">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/pictures/history-kept.svg" alt="" width={96} height={96} />
    </div>
  ),
});

export function BoardAppLoader() {
  return <BoardApp />;
}
