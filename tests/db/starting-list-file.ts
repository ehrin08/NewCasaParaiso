// Where the starting list is, and the check that it is one statement that cannot commit
// (design 0004, sections 4 and 11). Importing this touches nothing.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** From the repository root. Migration 7. */
export const STARTING_LIST = 'supabase/migrations/20261225151509_catalogue_starting_list.sql';

export const startingListText = () =>
  readFileSync(fileURLToPath(new URL(`../../${STARTING_LIST}`, import.meta.url)), 'utf8');

/** Comments and texts in quotes, in one pass, so that neither can hide inside the other. */
const COMMENTS_AND_QUOTES = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"/g;

/** What is wrong with the file, or null. The database test deletes nothing unless null. */
export function startingListProblem(text: string): string | null {
  // On the raw text, before anything is taken out: Postgres ends the block at the next $$
  // even inside what looks like a comment, and a backslash can change where a quote ends.
  if (text.split('$$').length !== 3) return 'it must hold $$ exactly twice, comments included';
  if (text.includes('\\')) return 'it must hold no backslash';
  const bare = text.replace(COMMENTS_AND_QUOTES, ' ');
  // No other "$" at all: a second block, or a $tag$ text that hides words, is refused.
  const body = /^\s*do\s+\$\$([^$]*)\$\$\s*;\s*$/i.exec(bare)?.[1];
  if (body === undefined) return 'it must be exactly one do $$ ... $$; block';
  const word = /\b(commit|rollback|execute|call)\b/i.exec(body)?.[1];
  return word ? `the block must not use "${word.toLowerCase()}"` : null;
}
