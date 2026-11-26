import { parseBoardMode, type BoardMode } from "@/lib/board/boardMode";
import { deviceKv } from "./deviceStore";

const KEY = "boardMode:v1";

/** The board mode this device was set to; cells when none was chosen or the stored value is unknown. */
export async function loadBoardMode(): Promise<BoardMode> {
  return parseBoardMode(await deviceKv.get(KEY));
}

export function saveBoardMode(mode: BoardMode): Promise<void> {
  return deviceKv.set(KEY, mode);
}
