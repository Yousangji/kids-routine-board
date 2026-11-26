"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_BOARD_MODE, type BoardMode } from "@/lib/board/boardMode";
import { loadBoardMode, saveBoardMode } from "@/lib/client/boardModeStore";

export type BoardModeApi = {
  readonly mode: BoardMode;
  /** False until the device's stored choice has been read, so the board never shows the wrong mode first. */
  readonly ready: boolean;
  /** True when the last choice could not be kept on this device (it still applies until the app is closed). */
  readonly saveFailed: boolean;
  readonly choose: (mode: BoardMode) => void;
};

/** The board mode of this device: read once at start, applied at once when chosen, and kept on the device. */
export function useBoardMode(): BoardModeApi {
  const [mode, setMode] = useState<BoardMode>(DEFAULT_BOARD_MODE);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const chosen = useRef(false);

  useEffect(() => {
    let live = true;
    loadBoardMode()
      .catch(() => DEFAULT_BOARD_MODE)
      .then((stored) => {
        if (!live) return;
        if (!chosen.current) setMode(stored);
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const choose = useCallback((next: BoardMode) => {
    chosen.current = true;
    setMode(next);
    setReady(true);
    saveBoardMode(next).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  }, []);

  return { mode, ready, saveFailed, choose };
}
