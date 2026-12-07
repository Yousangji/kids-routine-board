import { z } from "zod";
import { EnvError, loadPictureEnv } from "@/lib/env";
import { buildPicturePrompt } from "./picturePrompt";
import type { FlashcardCard } from "./types";

/** What draws a card's picture. The routes take it from `getPictureDrawer`, so tests and e2e put a fake in its place. */
export type PictureDrawer = {
  /** Resolves to the model's SVG text, unchecked. Rejects when nothing usable came back. */
  readonly drawPicture: (card: FlashcardCard) => Promise<string>;
};

/**
 * The models asked, in order. A picture is one short answer of plain shapes, so a fast stable model with a little
 * thinking is enough. The first is often too busy to answer (503); the next one is asked then, so a busy hour
 * does not leave a card without its picture.
 */
export const PICTURE_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash"] as const;

/** After a failed drawing the model is not asked again for this long: a card that cannot be drawn must not cost a call per visit. */
export const DRAW_RETRY_AFTER_MS = 60 * 60 * 1000;

const MAX_OUTPUT_TOKENS = 8000;
/** All the tries of one drawing together, inside the route's 90 seconds, so a slow drawing ends as a 502 and not a killed function. */
const DRAW_TIMEOUT_MS = 75_000;
const endpointOf = (model: string): string => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
/** Too busy, or too many requests: this model cannot answer now, and another may. */
const BUSY_STATUSES: ReadonlySet<number> = new Set([429, 503]);

/**
 * No model could be reached in time: every one was busy, or the answer did not come before the clock ran out.
 * Nothing was drawn, so asking again soon is right, unlike a drawing the model made and the check turned away.
 */
export class ModelUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelUnavailableError";
  }
}

/** How one model call ended, whichever model it was, and the text it wrote. */
export type DrawReply = { readonly outcome: "done" | "cut_off" | "declined"; readonly text: string };

export type CreateDrawing = (params: { readonly system: string; readonly user: string }) => Promise<DrawReply>;

/** The `<svg>…</svg>` inside the answer, so a code fence or a sentence around it does not cost the card its picture. */
export function extractSvg(text: string): string | null {
  const start = text.search(/<svg(?=[\s>])/i);
  const end = text.toLowerCase().lastIndexOf("</svg>");
  return start === -1 || end < start ? null : text.slice(start, end + "</svg>".length);
}

/** The drawer on top of one model call. A refusal, a cut-off answer or an answer without a drawing is an error. */
export function createDrawer(create: CreateDrawing): PictureDrawer {
  return {
    async drawPicture(card) {
      const reply = await create(buildPicturePrompt(card));
      if (reply.outcome === "declined") throw new Error("the model declined to draw this card");
      if (reply.outcome === "cut_off") throw new Error("the drawing was cut off");
      const svg = extractSvg(reply.text);
      if (!svg) throw new Error("the answer held no svg");
      return svg;
    },
  };
}

/** The part of a generateContent reply this file reads. Everything is optional: a blocked prompt has no candidates. */
const geminiReplySchema = z.object({
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() }).optional(),
      }),
    )
    .optional(),
});

/** Finish reasons that mean the answer is whole. Any other reason (SAFETY, PROHIBITED_CONTENT, …) is the model declining. */
const WHOLE = "STOP";
const CUT_OFF = "MAX_TOKENS";

/** A generateContent reply as a `DrawReply`. Parts the model marks as its thinking are not the answer. */
export function readGeminiReply(body: unknown): DrawReply {
  const reply = geminiReplySchema.parse(body);
  const candidate = reply.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).flatMap((part) => (part.text && !part.thought ? [part.text] : [])).join("");
  if (reply.promptFeedback?.blockReason || !candidate) return { outcome: "declined", text };
  if (candidate.finishReason === CUT_OFF) return { outcome: "cut_off", text };
  return { outcome: candidate.finishReason === undefined || candidate.finishReason === WHOLE ? "done" : "declined", text };
}

/** One call to the Gemini API per model, moving to the next model only when this one is too busy. */
export function geminiCreate(apiKey: string, fetchImpl: typeof fetch = fetch): CreateDrawing {
  const ask = (model: string, system: string, user: string, signal: AbortSignal): Promise<Response> =>
    fetchImpl(endpointOf(model), {
      method: "POST",
      // The key travels in a header, never in the address, so it cannot end up in a log of requests.
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel: "LOW" } },
      }),
      signal,
    });

  return async ({ system, user }) => {
    const statuses: string[] = [];
    // One clock for the whole drawing: a busy model answers in a moment, so the next one gets nearly all of it.
    const signal = AbortSignal.timeout(DRAW_TIMEOUT_MS);
    for (const model of PICTURE_MODELS) {
      const response = await ask(model, system, user, signal).catch((cause: unknown) => {
        throw new ModelUnavailableError(`${model} did not answer: ${cause instanceof Error ? cause.name : "unknown"}`);
      });
      if (response.ok) return readGeminiReply(await response.json());
      // The body of an error can repeat the request; the model and the status are enough to tell what went wrong.
      statuses.push(`${model} ${response.status}`);
      if (!BUSY_STATUSES.has(response.status)) throw new Error(`the model answered ${statuses.join(", ")}`);
    }
    throw new ModelUnavailableError(`the model answered ${statuses.join(", ")}`);
  };
}

/** The drawer of this instance, or null when GEMINI_API_KEY is not set (the pictures are off). A bad key setting is logged by name. */
export function getPictureDrawer(): PictureDrawer | null {
  try {
    const env = loadPictureEnv();
    return env ? createDrawer(geminiCreate(env.apiKey)) : null;
  } catch (error) {
    if (error instanceof EnvError) console.error(`[flashcards] ${error.message}`);
    return null;
  }
}
