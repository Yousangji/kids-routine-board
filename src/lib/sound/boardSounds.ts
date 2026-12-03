import { cheer, thump } from "./voices";

/** What the board asks to hear: the stamp landing on a card, or a whole section filled. */
export type SoundCue = "stamp" | "cheer";

export type BoardSounds = { readonly play: (cue: SoundCue) => void };

/** The wooden stamp reaches the card 38% into its 1050ms fall (`stamp-handle` in stamp.css). */
export const STAMP_LANDS_AFTER_S = 0.4;
/** The clapping waits for the thump to ring out first. */
export const CHEER_AFTER_S = 0.7;

type Output = { readonly context: AudioContext; readonly out: AudioNode };

function openOutput(createContext: () => AudioContext): Output {
  const context = createContext();
  // Pulls down the loudest moments, where claps and voices stack up.
  const limiter = context.createDynamicsCompressor();
  limiter.connect(context.destination);
  return { context, out: limiter };
}

/**
 * Plays the board's sounds. The audio output is opened at the first cue, because browsers only allow
 * sound to start from a touch; every cue comes from one. A device that cannot make sound is reported
 * once and the board carries on without it; a single sound that fails is reported and skipped.
 */
export function createBoardSounds(
  createContext: () => AudioContext = () => new AudioContext(),
  report: (message: string, cause: unknown) => void = (message, cause) => console.error(message, cause),
): BoardSounds {
  let output: Output | "unavailable" | undefined;

  const ready = (): Output | undefined => {
    if (output === undefined) {
      try {
        output = openOutput(createContext);
      } catch (cause) {
        output = "unavailable";
        report("[sound] this device cannot play the board's sounds", cause);
      }
    }
    return output === "unavailable" ? undefined : output;
  };

  return {
    play(cue) {
      const current = ready();
      if (!current) return;
      const { context, out } = current;
      try {
        // "suspended" before the first touch; iOS also sets "interrupted" after the app was in the background.
        if (context.state !== "running" && context.state !== "closed") {
          context.resume().catch((cause: unknown) => report("[sound] the audio output did not wake up", cause));
        }
        if (cue === "stamp") thump(context, out, context.currentTime + STAMP_LANDS_AFTER_S);
        else cheer(context, out, context.currentTime + CHEER_AFTER_S);
      } catch (cause) {
        report(`[sound] could not play the ${cue} sound`, cause);
      }
    },
  };
}
