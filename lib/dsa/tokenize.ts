/**
 * The one tokenizer, used by the corpus, the query and both paths.
 *
 * Lowercase, split on anything that is not a letter or digit, drop stopwords
 * and tokens shorter than 2 characters, de-duplicate while keeping order.
 * `\p{L}` keeps accented letters ("baño"), so Filipino spelling survives.
 */

export const MIN_TOKEN_LEN = 2;
/** The API rejects a raw query shorter than this before either path runs. */
export const MIN_QUERY_CHARS = 2;

const STOPWORDS = new Set(
  `
    a an the and or but if then than that this these those of in on at to from
    by for with without about over under into out up down is are was were be
    been being am do does did done have has had having i you he she it we they
    me him her us them my your his its our their mine yours theirs who whom
    whose which what when where why how not no nor so too very just also only
    again still as all any some each every few more most other such own same
    there here now
    ang mga ng nang sa na si sina ni nina kay kina ko mo niya namin natin ninyo
    nila ako ikaw siya kami tayo kayo sila ito iyan iyon yung yun lang din rin
    daw raw naman kasi pero tapos ba po opo oo hindi hinde para
    `.split(/\s+/),
);

const WORD = /[\p{L}\p{N}]+/gu;

function keep(token: string): boolean {
  return token.length >= MIN_TOKEN_LEN && !STOPWORDS.has(token);
}

/** Unique tokens in first-seen order. Same function for rows and queries. */
export function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  for (const raw of text.toLowerCase().match(WORD) ?? []) {
    if (keep(raw)) found.add(raw);
  }
  return [...found];
}

/** Every occurrence, duplicates included. Only the snapshot check uses this. */
export function tokenizeAll(text: string | null | undefined): string[] {
  if (!text) return [];
  return (text.toLowerCase().match(WORD) ?? []).filter(keep);
}

export { STOPWORDS };
