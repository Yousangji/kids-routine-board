/** The most a stored picture may weigh. A flat drawing of a few shapes is a few KB. */
export const PICTURE_SVG_MAX_BYTES = 60_000;

export type SvgRejection =
  | "too_large"
  | "not_one_svg"
  | "no_namespace"
  | "no_viewbox"
  | "script"
  | "foreign_object"
  | "event_handler"
  | "javascript_url"
  | "doctype"
  | "cdata"
  | "entity"
  | "image"
  | "animation"
  | "embedded_document"
  | "external_reference"
  | "text"
  | "unknown_element"
  | "unknown_attribute";

export type SvgCheck = { readonly ok: true; readonly svg: string } | { readonly ok: false; readonly reason: SvgRejection };

const reject = (reason: SvgRejection): SvgCheck => ({ ok: false, reason });

/** Tags that must not appear at all. Each is matched as `<name` followed by a space, `/` or `>`, in any case. */
const FORBIDDEN_TAGS: readonly (readonly [string, SvgRejection])[] = [
  ["script", "script"],
  ["foreignObject", "foreign_object"],
  ["image", "image"],
  ["set", "animation"],
  ["animate", "animation"],
  ["animateTransform", "animation"],
  ["animateMotion", "animation"],
  ["iframe", "embedded_document"],
  ["embed", "embedded_document"],
  ["object", "embedded_document"],
  // The child must recall the word, so a picture that spells it out is not a picture of it.
  ["text", "text"],
  ["tspan", "text"],
  ["textPath", "text"],
];

const hasTag = (svg: string, name: string): boolean => new RegExp(`<\\s*${name}(?=[\\s/>])`, "i").test(svg);

/** A tag, with quoted attribute values kept whole so a `>` inside one does not end it. */
const TAG = /<\s*([a-zA-Z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTRIBUTE = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const ENTITY = /&(?!(?:amp|lt|gt|quot|apos);)/;
const URL_FUNCTION = /url\(\s*(['"]?)\s*([^)'"]*)/gi;

/**
 * The whole vocabulary of a card picture. The lists above name what is dangerous, for a clear reason in the log; this
 * is the rule that decides: a drawing is these plain shapes with these attributes and nothing else. A name with a
 * prefix (`s:script`), a style sheet, a link or anything not thought of here is not in the list, so it is not let in.
 */
const ALLOWED_ELEMENTS: ReadonlySet<string> = new Set(["svg", "g", "path", "circle", "ellipse", "rect", "polygon", "polyline", "line"]);
const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set([
  "xmlns", "viewBox", "width", "height", "id", "transform", "opacity",
  "d", "points", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2",
  "fill", "fill-opacity", "fill-rule",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "stroke-opacity",
]);

const COMMENT = /<!--(?:(?!--)[\s\S])*-->/g;
/** An opening or closing tag in its strict form: a plain name, then attributes with quoted values that hold no `<`. */
const PLAIN_TAG = /<\/?([A-Za-z][A-Za-z0-9]*)((?:\s+[^\s=/"'<>]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*\/?>/g;

/** Every `<` must open a known shape (or close one), and every attribute must be a known one. */
function checkVocabulary(svg: string): SvgRejection | null {
  const body = svg.replace(COMMENT, "");
  const tags = [...body.matchAll(PLAIN_TAG)];
  if (tags.length !== (body.match(/</g) ?? []).length) return "unknown_element";
  for (const [, name, attributes] of tags) {
    if (!ALLOWED_ELEMENTS.has(name ?? "")) return "unknown_element";
    if (attributesOf(attributes ?? "").some((attribute) => !ALLOWED_ATTRIBUTES.has(attribute.name))) return "unknown_attribute";
  }
  return null;
}

type Attribute = { readonly name: string; readonly value: string };

function attributesOf(source: string): readonly Attribute[] {
  return [...source.matchAll(ATTRIBUTE)].map((match) => ({
    name: match[1] ?? "",
    value: (match[2] ?? match[3] ?? match[4] ?? "").trim(),
  }));
}

const isFragment = (value: string): boolean => value.startsWith("#");

function checkAttribute({ name, value }: Attribute): SvgRejection | null {
  const lower = name.toLowerCase();
  if (/^on/.test(lower)) return "event_handler";
  if (lower === "href" || lower === "xlink:href") return isFragment(value) ? null : "external_reference";
  if (lower === "src") return "external_reference";
  return null;
}

/**
 * Checks a drawing the model made before it is stored or shown. It accepts one `<svg>` document of a few shapes
 * and rejects, never repairs, anything that could run code, load something from outside, or write the word.
 * The picture is also only ever shown through an `<img>` and served under a policy that loads nothing, so this is
 * one wall of three; it is written to hold on its own.
 */
export function checkPictureSvg(raw: string): SvgCheck {
  const svg = raw.trim();
  if (new TextEncoder().encode(svg).length > PICTURE_SVG_MAX_BYTES) return reject("too_large");
  const opened = svg.match(/<\s*svg(?=[\s>])/gi) ?? [];
  const closed = svg.match(/<\/\s*svg\s*>/gi) ?? [];
  if (opened.length !== 1 || closed.length !== 1 || !/^<svg(?=[\s>])/i.test(svg) || !/<\/svg\s*>$/i.test(svg)) return reject("not_one_svg");

  if (/<!\s*(DOCTYPE|ENTITY)/i.test(svg)) return reject("doctype");
  if (/<!\[CDATA\[/i.test(svg)) return reject("cdata");
  // A comment is not read as markup, so an "&" in one ("outline & vein") is not an entity.
  if (ENTITY.test(svg.replace(COMMENT, ""))) return reject("entity");
  for (const [name, reason] of FORBIDDEN_TAGS) if (hasTag(svg, name)) return reject(reason);
  if (/javascript\s*:/i.test(svg)) return reject("javascript_url");

  for (const [, , value] of svg.matchAll(URL_FUNCTION)) if (!isFragment((value ?? "").trim())) return reject("external_reference");
  if (/@import/i.test(svg)) return reject("external_reference");
  // A backslash is how CSS spells `url(` without writing it; a drawing has no use for one.
  if (svg.includes("\\")) return reject("external_reference");

  const tags = [...svg.matchAll(TAG)];
  for (const tag of tags) {
    for (const attribute of attributesOf(tag[2] ?? "")) {
      const reason = checkAttribute(attribute);
      if (reason) return reject(reason);
    }
  }

  const rootAttributes = attributesOf(tags[0]?.[2] ?? "");
  if (!rootAttributes.some(({ name, value }) => name === "xmlns" && value === "http://www.w3.org/2000/svg")) return reject("no_namespace");
  if (!rootAttributes.some(({ name }) => name === "viewBox")) return reject("no_viewbox");
  const unknown = checkVocabulary(svg);
  if (unknown) return reject(unknown);
  return { ok: true, svg };
}
