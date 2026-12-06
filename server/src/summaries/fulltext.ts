// Full text of a paper from free, open sources (no API key): Europe PMC finds the PubMed Central copy, then
// the text comes from Europe PMC's full-text XML or, failing that, the PubMed Central article page.
// A summary is only ever drafted from full text: if neither source gives the whole paper, nothing is drafted.

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface FullText {
  ok: true;
  pmcid: string;
  source: "europepmc-xml" | "pmc-html";
  url: string;
  text: string;
}
export interface NoFullText {
  ok: false;
  reason: string;
}

/** Fewer words than this is an abstract or a landing page, not the paper. */
export const MIN_FULL_TEXT_WORDS = 1500;

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; hair-health-demo/0.1)" };

/** "DOI:10.1/x; PMID:123" → { doi, pmid } */
export function parseIdentifier(identifier: string): { doi?: string; pmid?: string } {
  const out: { doi?: string; pmid?: string } = {};
  for (const part of identifier.split(";").map((s) => s.trim())) {
    const m = part.match(/^(DOI|PMID):\s*(.+)$/i);
    if (m) out[m[1].toLowerCase() as "doi" | "pmid"] = m[2].trim();
  }
  return out;
}

const decode = (s: string) => s
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, "&");

const tidy = (s: string) => decode(s)
  .replace(/[​‌‍﻿]/g, "")
  .replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** JATS XML (Europe PMC) → plain text, without the reference list. */
export function xmlToText(xml: string): string {
  const body = xml
    .replace(/<ref-list[\s\S]*?<\/ref-list>/g, "")
    .replace(/<(xref|ext-link)[^>]*\/>/g, "")
    .replace(/<\/(p|title|caption|td|th|tr|li|sec|abstract)>/g, "\n");
  return tidy(body.replace(/<[^>]+>/g, " "));
}

/** PubMed Central article page → plain text of the article, without references or page furniture. */
export function htmlToText(html: string): string {
  const article = html.match(/<article[\s\S]*?<\/article>/)?.[0] ?? html;
  const body = article
    .replace(/<(script|style|nav|footer|header|button)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<section[^>]*(?:id|class)="[^"]*(?:ref-list|references)[^"]*"[\s\S]*?<\/section>/g, "")
    .replace(/<\/(p|h\d|li|tr|div|section|caption)>/g, "\n");
  return tidy(body.replace(/<[^>]+>/g, " "));
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

async function getText(fetchImpl: Fetch, url: string): Promise<string | null> {
  try {
    const res = await fetchImpl(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/** Finds the paper's PubMed Central id through Europe PMC search (by DOI, else PMID). */
export async function findPmcid(identifier: string, fetchImpl: Fetch = fetch): Promise<string | null> {
  const { doi, pmid } = parseIdentifier(identifier);
  const queries = [doi && `DOI:"${doi}"`, pmid && `EXT_ID:${pmid} AND SRC:MED`].filter(Boolean) as string[];
  for (const q of queries) {
    const body = await getText(fetchImpl,
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&resultType=lite`);
    if (!body) continue;
    try {
      const pmcid = JSON.parse(body)?.resultList?.result?.[0]?.pmcid;
      if (pmcid) return pmcid;
    } catch { /* not JSON: try the next query */ }
  }
  return null;
}

export async function fetchFullText(identifier: string, fetchImpl: Fetch = fetch): Promise<FullText | NoFullText> {
  const pmcid = await findPmcid(identifier, fetchImpl);
  if (!pmcid) return { ok: false, reason: "no PubMed Central copy (not open access); open it with library access" };
  const tries: [FullText["source"], string, (s: string) => string][] = [
    ["europepmc-xml", `https://www.ebi.ac.uk/europepmc/webservices/rest/${pmcid}/fullTextXML`, xmlToText],
    ["pmc-html", `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`, htmlToText],
  ];
  let botCheck = false;
  for (const [source, url, toText] of tries) {
    const raw = await getText(fetchImpl, url);
    if (!raw) continue;
    if (/recaptcha|captcha-delivery|challenge-platform/i.test(raw.slice(0, 5000))) { botCheck = true; continue; }
    const text = toText(raw);
    if (words(text) >= MIN_FULL_TEXT_WORDS) return { ok: true, pmcid, source, url, text };
  }
  if (botCheck) return { ok: false, reason: `${pmcid}: PubMed Central answered with a bot check; try again later` };
  return { ok: false, reason: `${pmcid}: the full text couldn't be downloaded (publisher restriction or abstract only)` };
}

/** Runs fn over items with at most `limit` in flight; results keep the items' order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}
