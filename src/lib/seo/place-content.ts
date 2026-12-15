import { readFileSync } from "node:fs";
import path from "node:path";

// Hand-written local blurbs for place hub pages, one Markdown file per place
// at content/places/{city}/{place...}.md, e.g.
//   content/places/greater-noida/noida-extension/gaur-city-2.md
// A file is plain paragraphs separated by blank lines; [text](/path) becomes a
// link. Front matter `draft: true` keeps it off the site until it's ready.
// Files are bundled with the page routes (outputFileTracingIncludes in next.config.ts).

const root = path.join(process.cwd(), "content", "places");
const cache = new Map<string, string[] | undefined>();

function parse(source: string): string[] | undefined {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const front = match?.[1] || "";
  if (/^draft:\s*true\s*$/m.test(front)) return undefined;
  const body = match ? source.slice(match[0].length) : source;
  const paragraphs = body.split(/\r?\n\s*\r?\n/).map((part) => part.replace(/\s*\r?\n\s*/g, " ").trim()).filter((part) => part && !part.startsWith("<!--"));
  return paragraphs.length ? paragraphs : undefined;
}

/** The published blurb for a place path like "/greater-noida/noida-extension", as paragraphs, or undefined. */
export function placeBlurb(placePath: string): string[] | undefined {
  if (!/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(placePath)) return undefined;
  if (cache.has(placePath) && process.env.NODE_ENV === "production") return cache.get(placePath);
  let blurb: string[] | undefined;
  try {
    blurb = parse(readFileSync(path.join(root, `${placePath.slice(1)}.md`), "utf8"));
  } catch {
    blurb = undefined;
  }
  cache.set(placePath, blurb);
  return blurb;
}
