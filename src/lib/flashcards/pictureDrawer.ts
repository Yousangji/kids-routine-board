import Anthropic from "@anthropic-ai/sdk";
import { EnvError, loadPictureEnv } from "@/lib/env";
import { buildPicturePrompt } from "./picturePrompt";
import type { FlashcardCard } from "./types";

/** What draws a card's picture. The routes take it from `getPictureDrawer`, so tests and e2e put a fake in its place. */
export type PictureDrawer = {
  /** Resolves to the model's SVG text, unchecked. Rejects when nothing usable came back. */
  readonly drawPicture: (card: FlashcardCard) => Promise<string>;
};

/**
 * Opus 5.5, the model the Claude API guidance names as the default. A picture is one short answer, so the cost is
 * small, and a drawing that stays inside the rules (flat shapes, no text, one document) is what the card needs.
 */
export const PICTURE_MODEL = "claude-opus-5-5";

/** After a failed drawing the model is not asked again for this long: a card that cannot be drawn must not cost a call per visit. */
export const DRAW_RETRY_AFTER_MS = 60 * 60 * 1000;

const MAX_TOKENS = 8000;
/** One try and one retry must both fit inside the route's 90 seconds. */
const REQUEST_TIMEOUT_MS = 40_000;

type Block = { readonly type: string; readonly text?: string };

/** The part of a Messages reply this file reads. */
export type DrawReply = { readonly stop_reason: string | null; readonly content: readonly Block[] };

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
      if (reply.stop_reason === "refusal") throw new Error("the model declined to draw this card");
      if (reply.stop_reason === "max_tokens") throw new Error("the drawing was cut off");
      const text = reply.content.flatMap((block) => (block.type === "text" && block.text ? [block.text] : [])).join("");
      const svg = extractSvg(text);
      if (!svg) throw new Error("the answer held no svg");
      return svg;
    },
  };
}

function anthropicCreate(apiKey: string): CreateDrawing {
  const client = new Anthropic({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 1 });
  return ({ system, user }) =>
    client.beta.messages.create({
      model: PICTURE_MODEL,
      max_tokens: MAX_TOKENS,
      // Opus 5.5 thinks on every request; a flat drawing needs little of it.
      output_config: { effort: "low" },
      // A safety decline is re-run on the fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: user }],
    });
}

/** The drawer of this instance, or null when ANTHROPIC_API_KEY is not set (the pictures are off). A bad key setting is logged by name. */
export function getPictureDrawer(): PictureDrawer | null {
  try {
    const env = loadPictureEnv();
    return env ? createDrawer(anthropicCreate(env.apiKey)) : null;
  } catch (error) {
    if (error instanceof EnvError) console.error(`[flashcards] ${error.message}`);
    return null;
  }
}
