// Where the starting list is, and the check that it is one statement that cannot commit
// (design 0004, sections 4 and 11). Importing this touches nothing.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * From the repository root. It waits outside supabase/migrations/ so that it is not
 * pushed with files 4 to 6. To make it migration 7, move the file there under a later
 * timestamp, name it *_catalogue_starting_list.sql, and change only this line.
 */
export const STARTING_LIST = 'docs/decisions/0004-starting-list.sql.txt';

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
