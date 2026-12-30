import { isTrapKind, type TrapKind } from '../shared/listening';

export function navigate(path: string) {
  window.location.hash = path;
}

/** The address after "#/": its path parts and its ?query (#/dict?q=食べた). */
export function readHash(hash = window.location.hash): { parts: string[]; params: URLSearchParams } {
  const raw = hash.replace(/^#\/?/, '');
  const at = raw.indexOf('?');
  const [path, query] = at < 0 ? [raw, ''] : [raw.slice(0, at), raw.slice(at + 1)];
  return { parts: path.split('/').filter(Boolean).map(decode), params: new URLSearchParams(query) };
}

/** A path part as written, or as it is when it isn't a valid %-escape (a mistyped link shows "not found" instead of breaking the app). */
function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** A positive whole number from the address, or null. */
export function idParam(value: string | null | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** "#/path?a=1", leaving out empty values. */
export function hashFor(path: string, params: Record<string, string | number | null | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
  const query = q.toString();
  return `#/${path}${query ? `?${query}` : ''}`;
}

/**
 * Where the dictionary was opened from: what you searched for, the list to
 * add words to, and the entries you came through to this one, oldest first
 * (家庭菜園 › 菜園: Back goes one step, Mikita, 16 Nov).
 */
export interface DictContext {
  q?: string;
  list?: number | null;
  from?: number[];
}

/** The dictionary's search, with your query in the address so Back returns to it. */
export const dictHref = (ctx: DictContext = {}) => hashFor('dict', { q: ctx.q, list: ctx.list });

/** Adding many words at once: to a list, or into a kanji lesson. */
export const addManyHref = (to: { list?: number | null; lesson?: number | null } = {}) => hashFor('dict/many', to);

/** A dictionary entry's page. */
export const entryHref = (seq: number, ctx: DictContext = {}) => hashFor(`dict/${seq}`, { q: ctx.q, list: ctx.list, from: ctx.from?.join(',') });

/** The entries in `?from=` ("12,34"), leaving out anything that isn't one. */
export const fromParam = (params: URLSearchParams): number[] =>
  (params.get('from') ?? '')
    .split(',')
    .map((v) => idParam(v))
    .filter((n) => n !== null);

/** The list number in `?list=`, when it's one. */
export const listParam = (params: URLSearchParams) => idParam(params.get('list'));

/** A kanji's page. */
export const kanjiHref = (literal: string) => hashFor(`kanji/${encodeURIComponent(literal)}`);

/** A list with one of its words open (`?word=` is the word's id). */
export const wordHref = (listId: number, wordId: number) => hashFor(`lists/${listId}`, { word: wordId });

/** Changes the address without a new history step or a hashchange (the search box, as you type). */
export function replaceHash(hash: string) {
  if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
}

/** A kanji course's page; `link` opens its "Link words to lessons" from a list. */
export const courseHref = (id: number, link?: { list: number | null }) => (link ? hashFor(`kanji-courses/${id}/link`, { list: link.list }) : hashFor(`kanji-courses/${id}`));

/** A kanji lesson's page. */
export const lessonHref = (id: number) => hashFor(`kanji-lessons/${id}`);

/** A batch of a lesson to learn (1-based). */
export const batchHref = (lessonId: number, number: number) => hashFor(`kanji-lessons/${lessonId}/batches/${number}`);

/** A pair set's page: its pairs side by side, to study. */
export const pairSetHref = (id: number) => hashFor(`pair-sets/${id}`);

/** A pair's editor; `fromSet` is the set you opened it from, which Back and Save return to. */
export const pairHref = (id: number, fromSet?: number) => hashFor(`pairs/${id}`, { set: fromSet });

/** A group of a set's pairs to learn (1-based), as a lesson's kanji batch. */
export const pairGroupHref = (setId: number, n: number) => hashFor(`pair-sets/${setId}/groups/${n}`);

/** A set's test practice, in the school test's shape. */
export const pairTestHref = (setId: number) => hashFor(`pair-sets/${setId}/test`);

/** The editor for a new pair in this set. */
export const newPairHref = (setId: number) => hashFor(`pair-sets/${setId}/new`);

/** Today's listening questions; `more` asks for that many beyond the day's; `trap`, a practice round of questions with that trap. */
export const listeningGoHref = (more?: number, trap?: TrapKind) => hashFor('listening/go', { more, trap });

/** The exam: the one going on, or the start of the next (#/listening/exam); `id` an exam's results, `review` going through its answers. */
export const listeningExamHref = (id?: number, review = false) => hashFor(id ? `listening/exams/${id}${review ? '/review' : ''}` : 'listening/exam');

/** A trap kind from the address, null when it isn't one. */
export const trapParam = (v: string | null): TrapKind | null => (isTrapKind(v) ? v : null);
