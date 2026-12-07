import { describe, expect, it } from "vitest";
import { checkPictureSvg, PICTURE_SVG_MAX_BYTES, type SvgRejection } from "./pictureSvg";

const NS = `xmlns="http://www.w3.org/2000/svg"`;

/** A drawing that passes, with `inside` between the tags and `rootExtra` on the root. */
const svg = (inside = `<circle cx="100" cy="100" r="60" fill="#ffe14a" stroke="#3d4f86" stroke-width="6"/>`, rootExtra = ""): string =>
  `<svg ${NS} viewBox="0 0 200 200"${rootExtra}>${inside}</svg>`;

describe("checkPictureSvg", () => {
  it("accepts a flat drawing and returns it trimmed", () => {
    const drawing = svg();
    expect(checkPictureSvg(`\n  ${drawing}  \n`)).toEqual({ ok: true, svg: drawing });
  });

  it("accepts every plain shape, grouped and transformed, with a comment beside them", () => {
    const drawing = svg(
      `<!-- the apple --><g id="apple" transform="rotate(5 10 10)" opacity="0.9"><path d="M0 0 L5 5" fill="none" stroke="#3d4f86" stroke-linecap="round"/>` +
        `<ellipse cx="5" cy="5" rx="3" ry="2"/><rect x="1" y="1" width="4" height="4" rx="1"/><polygon points="0,0 4,0 2,3"/>` +
        `<polyline points="0,0 4,4"/><line x1="0" y1="0" x2="4" y2="4" stroke-width="4"/></g>`,
    );
    expect(checkPictureSvg(drawing).ok).toBe(true);
  });

  it("accepts an ampersand inside a comment, as the model writes in its notes", () => {
    expect(checkPictureSvg(svg(`<!-- Leaf Outline & Vein --><path d="M0 0"/>`)).ok).toBe(true);
  });

  it("still rejects an ampersand outside a comment", () => {
    expect(checkPictureSvg(svg(`<!-- note --><path d="M0 0" id="a&b"/>`))).toEqual({ ok: false, reason: "entity" });
  });

  const S = ` xmlns:s="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink" xmlns:h="http://www.w3.org/1999/xhtml"`;

  it.each<[string, string]>([
    ["a script under a namespace prefix", svg(`<s:script>alert(1)</s:script>`, S)],
    ["text under a namespace prefix", svg(`<s:text x="10" y="50">apple</s:text>`, S)],
    ["an image under a prefix with a prefixed href", svg(`<s:image x:href="https://evil.example/p.png"/>`, S)],
    ["a link with a prefixed href", svg(`<a x:href="https://evil.example/"><rect width="200" height="200"/></a>`, S)],
    ["a tag whose name starts with an underscore", svg(`<_:a href="https://evil.example/" onclick="alert(1)"><rect/></_:a>`, ` xmlns:_="http://www.w3.org/2000/svg"`)],
    ["an xhtml meta refresh", svg(`<h:meta http-equiv="refresh" content="0;url=https://evil.example/"/>`, S)],
    ["a form inside a prefixed foreignObject", svg(`<s:foreignObject><h:form action="https://evil.example/"><h:input name="p"/></h:form></s:foreignObject>`, S)],
    ["a css escape that spells url", svg(`<style>rect{fill:u\\72l(https://evil.example/p.png)}</style>`)],
    ["a css escape that spells import", svg(`<style>@\\69mport 'https://evil.example/x.css';</style>`)],
    ["image-set with a quoted address", svg(`<rect style="background:image-set('https://evil.example/p.png' 1x)"/>`)],
    ["a style sheet", svg(`<style>rect{fill:red}</style>`)],
    ["a style attribute", svg(`<rect style="fill:red"/>`)],
    ["a gradient", svg(`<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/>`)],
    ["a title that names the word", svg(`<title>apple</title>`)],
    ["a use element", svg(`<g id="leaf"/><use href="#leaf"/>`)],
    ["an attribute outside the list", svg(`<rect data-note="a"/>`)],
    ["a processing instruction", svg(`<?xml-stylesheet href="https://evil.example/x.css"?>`)],
  ])("rejects %s", (_name, drawing) => {
    expect(checkPictureSvg(drawing).ok).toBe(false);
  });

  it.each<[string, string, SvgRejection]>([
    ["a script element", svg(`<script>alert(1)</script>`), "script"],
    ["a script element in upper case", svg(`<SCRIPT src="x"></SCRIPT>`), "script"],
    ["a foreignObject", svg(`<foreignObject><div/></foreignObject>`), "foreign_object"],
    ["an onload handler on the root", svg("", ` onload="alert(1)"`), "event_handler"],
    ["an onclick handler on a shape", svg(`<circle r="3" onclick="x()"/>`), "event_handler"],
    ["a handler with spaces around the equals sign", svg(`<circle r="3" onmouseover = 'x()'/>`), "event_handler"],
    ["a javascript: link", svg(`<a href="javascript:alert(1)"><circle r="3"/></a>`), "javascript_url"],
    ["a javascript: value outside href", svg(`<circle r="3" data-x="javascript:alert(1)"/>`), "javascript_url"],
    ["a javascript: value with a space before the colon", svg(`<circle r="3" data-x="JavaScript :alert(1)"/>`), "javascript_url"],
    ["a DOCTYPE", `<!DOCTYPE svg SYSTEM "x.dtd">${svg()}`, "not_one_svg"],
    ["a DOCTYPE inside the document", svg(`<!DOCTYPE svg>`), "doctype"],
    ["an ENTITY declaration", svg(`<!ENTITY xxe SYSTEM "file:///etc/passwd">`), "doctype"],
    ["a CDATA section", svg(`<style><![CDATA[circle{fill:red}]]></style>`), "cdata"],
    ["a character reference that could hide a keyword", svg(`<a href="&#106;avascript:alert(1)"><circle r="3"/></a>`), "entity"],
    ["a named entity", svg(`<circle r="3" data-x="&xxe;"/>`), "entity"],
    ["an image element", svg(`<image href="#a"/>`), "image"],
    ["an external href", svg(`<use href="https://example.com/a.svg#b"/>`), "external_reference"],
    ["an external xlink:href", svg(`<use xlink:href="//example.com/a.svg#b"/>`), "external_reference"],
    ["a relative href", svg(`<use href="other.svg#b"/>`), "external_reference"],
    ["a data: href", svg(`<use href="data:image/svg+xml;base64,AAAA"/>`), "external_reference"],
    ["an external url() in an attribute", svg(`<circle r="3" fill="url(https://example.com/p.svg#x)"/>`), "external_reference"],
    ["an external url() in a style element", svg(`<style>circle{fill:url("http://example.com/x")}</style>`), "external_reference"],
    ["a data: url()", svg(`<circle r="3" style="fill:url(data:image/png;base64,AAAA)"/>`), "external_reference"],
    ["a CSS @import", svg(`<style>@import "x.css";</style>`), "external_reference"],
    ["a src attribute", svg(`<circle r="3" src="x"/>`), "external_reference"],
    ["an animate element that could set an href", svg(`<a><animate attributeName="href" values="javascript:x"/></a>`), "animation"],
    ["a set element", svg(`<a><set attributeName="href" to="x"/></a>`), "animation"],
    ["an iframe", svg(`<iframe src="x"/>`), "embedded_document"],
    ["an embed", svg(`<embed src="x"/>`), "embedded_document"],
    ["a text element, because the picture may not spell the word", svg(`<text x="10" y="10">사과</text>`), "text"],
    ["a tspan", svg(`<tspan>a</tspan>`), "text"],
  ])("rejects %s", (_name, input, reason) => {
    expect(checkPictureSvg(input)).toEqual({ ok: false, reason });
  });

  it.each<[string, string]>([
    ["an empty string", ""],
    ["plain text", "Here is your picture"],
    ["a picture wrapped in a sentence", `Sure! ${svg()}`],
    ["a code fence", "```svg\n" + svg() + "\n```"],
    ["two svg documents", svg() + svg()],
    ["a nested svg", svg(`<svg ${NS} viewBox="0 0 1 1"></svg>`)],
    ["an unclosed svg", `<svg ${NS} viewBox="0 0 200 200"><circle r="3"/>`],
    ["an xml declaration before the root", `<?xml version="1.0"?>${svg()}`],
    ["a different root element", `<html ${NS}></html>`],
    ["text after the closing tag", `${svg()} thanks`],
  ])("rejects %s as not one svg document", (_name, input) => {
    expect(checkPictureSvg(input)).toEqual({ ok: false, reason: "not_one_svg" });
  });

  it("rejects a drawing over the size limit, counting bytes and not characters", () => {
    const padding = "가".repeat(Math.ceil(PICTURE_SVG_MAX_BYTES / 3) + 1);
    expect(checkPictureSvg(svg(`<!-- ${padding} -->`))).toEqual({ ok: false, reason: "too_large" });
  });

  it("accepts a drawing just under the size limit", () => {
    const base = svg(`<!--  -->`).length;
    const filler = "a".repeat(PICTURE_SVG_MAX_BYTES - base - 10);
    expect(checkPictureSvg(svg(`<!-- ${filler} -->`)).ok).toBe(true);
  });

  it("rejects a root with no SVG namespace, which a browser would not draw as an image", () => {
    expect(checkPictureSvg(`<svg viewBox="0 0 200 200"><circle r="3"/></svg>`)).toEqual({ ok: false, reason: "no_namespace" });
    expect(checkPictureSvg(`<svg xmlns="http://example.com/other" viewBox="0 0 200 200"></svg>`)).toEqual({ ok: false, reason: "no_namespace" });
  });

  it("rejects a root with no viewBox, which would not scale", () => {
    expect(checkPictureSvg(`<svg ${NS} width="200" height="200"><circle r="3"/></svg>`)).toEqual({ ok: false, reason: "no_viewbox" });
  });
});
