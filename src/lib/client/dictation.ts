/** Why dictation did not give text. A closed set, so every one gets its own Korean message. */
export type DictationProblem = "unsupported" | "denied" | "no-speech" | "network" | "failed";

/** The parts of the Web Speech API this app uses. TypeScript's DOM lib does not ship them. */
type SpeechAlternative = { readonly transcript: string };
type SpeechResult = { readonly isFinal: boolean; readonly length: number; readonly [index: number]: SpeechAlternative | undefined };
type SpeechResultEvent = { readonly results: { readonly length: number; readonly [index: number]: SpeechResult | undefined } };
type SpeechErrorEvent = { readonly error: string };

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionConstructor = new () => Recognition;
type SpeechWindow = { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };

function constructorOf(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speech = window as unknown as SpeechWindow;
  return speech.SpeechRecognition ?? speech.webkitSpeechRecognition ?? null;
}

export const isDictationSupported = (): boolean => constructorOf() !== null;

export type DictationHandlers = {
  readonly lang: string;
  /** Words heard so far, not final yet. */
  readonly onInterim: (text: string) => void;
  readonly onFinal: (text: string) => void;
  readonly onProblem: (problem: DictationProblem) => void;
  /** Always called once at the end, after a result, a problem or a stop. */
  readonly onEnd: () => void;
};

export type Dictation = {
  /** Ends listening; the words heard so far still arrive as a final result. */
  readonly stop: () => void;
  /** Ends listening and drops everything, for when the screen goes away. No callback is called afterwards. */
  readonly cancel: () => void;
};

const NOTHING: Dictation = { stop: () => undefined, cancel: () => undefined };

/** `aborted` is what we ask for ourselves, so it is not a problem. */
function problemOf(error: string): DictationProblem | null {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "no-speech":
      return "no-speech";
    case "network":
      return "network";
    case "aborted":
      return null;
    default:
      return "failed";
  }
}

function textsOf(event: SpeechResultEvent): { readonly final: string; readonly interim: string } {
  const parts = Array.from({ length: event.results.length }, (_, index) => event.results[index]).flatMap((result) =>
    result ? [{ isFinal: result.isFinal, text: result[0]?.transcript ?? "" }] : [],
  );
  const join = (isFinal: boolean) => parts.filter((part) => part.isFinal === isFinal).map((part) => part.text).join(" ");
  return { final: join(true), interim: join(false) };
}

/**
 * Listens once, in Korean by default. Safari only lets speech start from a tap, so call this
 * synchronously inside the tap handler and never from a timer or a callback.
 */
export function startDictation(handlers: DictationHandlers): Dictation {
  const Constructor = constructorOf();
  if (!Constructor) {
    handlers.onProblem("unsupported");
    handlers.onEnd();
    return NOTHING;
  }
  const recognition = new Constructor();
  recognition.lang = handlers.lang;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onresult = (event) => {
    const { final, interim } = textsOf(event);
    if (final !== "") handlers.onFinal(final);
    else handlers.onInterim(interim);
  };
  recognition.onerror = (event) => {
    const problem = problemOf(event.error);
    if (problem) handlers.onProblem(problem);
  };
  recognition.onend = () => handlers.onEnd();
  try {
    recognition.start();
  } catch {
    // start() throws when a session is already running.
    recognition.onresult = recognition.onerror = recognition.onend = null;
    handlers.onProblem("failed");
    handlers.onEnd();
    return NOTHING;
  }
  return {
    stop: () => recognition.stop(),
    cancel: () => {
      recognition.onresult = recognition.onerror = recognition.onend = null;
      recognition.abort();
    },
  };
}
