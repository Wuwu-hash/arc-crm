/* Forgiving text matching for global search and the Recent deals filter: ignores case and accents,
   tolerates a typo or two ("nortstar" → Northstar) and matches phone numbers by their digits.
   Never builds a RegExp from the query, so special characters and emoji are just text. */

export const MAX_QUERY = 100;

/** what the user typed, made safe to search with: trimmed, whitespace collapsed, capped at 100 characters */
export const cleanQuery = (q: string) => q.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY);

export type Range = [start: number, end: number];
export type Match = { score: number; ranges: Range[] };

/** lowercased, accent-free copy of `text`, with each character's index in the original */
function fold(text: string) {
  let out = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const f = text[i].normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    for (const ch of f) {
      out += ch;
      map.push(i);
    }
  }
  map.push(text.length);
  return { out, map };
}

const foldQuery = (q: string) => fold(q).out;

/** Damerau–Levenshtein (optimal string alignment), stopping early once past `max` */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

const typoBudget = (len: number) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

/** words of the folded text with where they start */
function words(folded: string) {
  const out: { w: string; at: number }[] = [];
  const re = /[\p{L}\p{N}]+/gu;
  for (let m = re.exec(folded); m; m = re.exec(folded)) out.push({ w: m[0], at: m.index });
  return out;
}

/** How well `query` matches `text`, and which characters to highlight. null when it doesn't. */
export function match(query: string, text: string): Match | null {
  const q = foldQuery(cleanQuery(query));
  if (!q) return null;
  const { out: t, map } = fold(text);
  const toRange = (s: number, e: number): Range => [map[s], map[e]];

  // 1. the whole query as typed
  const at = t.indexOf(q);
  if (at >= 0) {
    const wordStart = at === 0 || !/[\p{L}\p{N}]/u.test(t[at - 1]);
    return { score: at === 0 ? 100 : wordStart ? 90 : 70, ranges: [toRange(at, at + q.length)] };
  }

  // 2. phone numbers and amounts: compare digits only ("0803 555" finds "+234 803 555 0147")
  const qDigits = q.replace(/\D/g, "");
  if (qDigits.length >= 3 && qDigits.length >= q.replace(/[\s+()\-.,$]/g, "").length) {
    const digitIdx: number[] = [];
    let digits = "";
    for (let i = 0; i < t.length; i++) if (/\d/.test(t[i])) (digits += t[i]), digitIdx.push(i);
    const d = digits.indexOf(qDigits) >= 0 ? digits.indexOf(qDigits) : digits.indexOf(qDigits.replace(/^0+/, ""));
    if (d >= 0) {
      const len = digits.indexOf(qDigits) >= 0 ? qDigits.length : qDigits.replace(/^0+/, "").length;
      return { score: 65, ranges: [toRange(digitIdx[d], digitIdx[d + len - 1] + 1)] };
    }
  }

  // 3. every word of the query, each exact or within a typo or two, in any order
  const tw = words(t);
  const ranges: Range[] = [];
  let score = 60;
  for (const token of q.split(" ").filter(Boolean)) {
    let best: { cost: number; at: number; len: number } | null = null;
    const budget = typoBudget(token.length);
    for (const { w, at: wAt } of tw) {
      if (w.startsWith(token)) {
        best = { cost: 0, at: wAt, len: token.length };
        break;
      }
      if (!budget) continue;
      // against the whole word, and against its start (for half-typed words)
      for (const len of [w.length, token.length - 1, token.length, token.length + 1]) {
        if (len < 1 || len > w.length) continue;
        const c = distance(token, w.slice(0, len), budget);
        if (c <= budget && (!best || c < best.cost)) best = { cost: c, at: wAt, len };
      }
    }
    if (!best) return null;
    score -= best.cost * 12;
    ranges.push(toRange(best.at, best.at + best.len));
  }
  return { score, ranges };
}

/** best match across a record's fields; `field` says which one matched (0 = the name) */
export function matchFields(query: string, fields: string[]) {
  let best: (Match & { field: number }) | null = null;
  fields.forEach((f, i) => {
    const m = match(query, f);
    // a name match beats the same score on a secondary field
    if (m && (!best || m.score - (i ? 15 : 0) > best.score - (best.field ? 15 : 0))) best = { ...m, field: i };
  });
  return best as (Match & { field: number }) | null;
}
