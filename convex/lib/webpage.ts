"use node";
/**
 * Reads a public web page as plain text, for link dumps. Node runtime only (imported by ai.ts).
 *
 * Guards: http(s) on default ports, public addresses only (checked again after every redirect),
 * 15 s timeout, 2 MB cap, HTML or plain text only.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const MAX_TEXT = 8000;

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https links can be read.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("That link uses an unusual port.");
  if (url.username || url.password) throw new Error("Links with a login in them can't be read.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error("That address isn't public.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new Error("That address isn't public.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(text: string) {
  return text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Main text of an HTML page: drops scripts, styles, navigation and footers; keeps headings and paragraphs. */
function htmlToText(html: string): { title: string; text: string } {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const body = (html.match(/<article[\s\S]*?<\/article>/i) ?? html.match(/<main[\s\S]*?<\/main>/i) ?? html.match(/<body[\s\S]*<\/body>/i))?.[0] ?? html;
  const text = decode(
    body
      .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|\/p|\/h[1-6]|\/li|\/tr|\/div|\/section)[^>]*>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return { title, text };
}

/** Fetches the page and returns its title and main text (at most 8,000 characters). */
export async function readWebPage(address: string): Promise<{ title: string; text: string }> {
  let url = new URL(address);
  let res: Response | undefined;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      headers: { "user-agent": "ScrawlBot/1.0 (+reads one page a user pasted)", accept: "text/html,text/plain;q=0.9" },
    });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    url = new URL(next, url);
    if (hop === MAX_REDIRECTS) throw new Error("That link redirects too many times.");
  }
  if (!res || !res.ok) throw new Error(`The page answered ${res?.status ?? "nothing"}.`);
  const type = res.headers.get("content-type") ?? "";
  if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) throw new Error("That link isn't a web page (only HTML or text pages can be read).");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("That page is too large.");

  // Read at most MAX_BYTES, even if the server lied about the length.
  const reader = res.body?.getReader();
  if (!reader) throw new Error("The page was empty.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const raw = new TextDecoder().decode(Buffer.concat(chunks));
  const page = /text\/plain/i.test(type) ? { title: "", text: raw.trim() } : htmlToText(raw);
  if (page.text.length < 40) throw new Error("Couldn't find readable text on that page.");
  return { title: page.title.slice(0, 200), text: page.text.slice(0, MAX_TEXT) };
}
