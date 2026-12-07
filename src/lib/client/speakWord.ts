import type { FlashcardLang } from "@/lib/flashcards/types";

/** The BCP 47 tag the browser's voice is picked by. */
export const SPEECH_LANG: Readonly<Record<FlashcardLang, string>> = { ko: "ko-KR", en: "en-US" };

/** Speech synthesis, which every browser this board runs in has; a device without it just stays silent. */
type Synthesis = Pick<SpeechSynthesis, "speak" | "cancel">;

function synthesisOf(host: { speechSynthesis?: Synthesis } | undefined): Synthesis | null {
  return host?.speechSynthesis ?? null;
}

/**
 * Reads a word aloud in its language. A word still being read is cut off first, so tapping the card twice does not
 * queue it twice. Returns false when the device cannot speak.
 */
export function speakWord(word: string, lang: FlashcardLang, host: { speechSynthesis?: Synthesis } | undefined = globalThis.window): boolean {
  const synthesis = synthesisOf(host);
  if (!synthesis || typeof SpeechSynthesisUtterance === "undefined") return false;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = SPEECH_LANG[lang];
  synthesis.cancel();
  synthesis.speak(utterance);
  return true;
}

/** Stops a word that is being read, for when the card is left. */
export function stopSpeaking(host: { speechSynthesis?: Synthesis } | undefined = globalThis.window): void {
  synthesisOf(host)?.cancel();
}
