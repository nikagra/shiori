// Easy news from NHK (Mikita, 2 Jan 2027): a story now and then, about once a
// week or whenever he likes, never a daily task. NHK's site has no public
// feed and forbids copying its text, so Shiori keeps no story: it links to
// the site, takes the words you want into a News list, and, unless turned
// off, shows a line on Today until you answer it, whenever a week has passed
// without a story or a "Not now" (and from the start, before either).

/** NHK やさしいことばニュース (NEWS WEB EASY), part of NHK ONE. */
export const NHK_EASY_URL = 'https://news.web.nhk/news/easy/';

/** The list words from a story go to, made the first time. */
export const NEWS_LIST = 'News';

/** Days without a story (or a "Not now") before Today's line comes back. */
export const NUDGE_DAYS = 7;

export interface NewsState {
  /** When you last said you read a story; null before the first. */
  lastReadAt: string | null;
  /** When you last answered Today's line with "Not now". */
  notNowAt: string | null;
  /** Today says so after NUDGE_DAYS without a story. */
  weeklyReminder: boolean;
}

/** What POST /news takes: a story read, a "Not now" on Today's line, or the reminder on or off. */
export type NewsChange = { read: true } | { notNow: true } | { weeklyReminder: boolean };

export const DEFAULT_NEWS: NewsState = { lastReadAt: null, notNowAt: null, weeklyReminder: true };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Today's line shows when the reminder is on and neither a story nor a
 * "Not now" came in the last NUDGE_DAYS; before either, it shows too.
 */
export function nudgeDue(state: NewsState, now: Date): boolean {
  if (!state.weeklyReminder) return false;
  const last = Math.max(...[state.lastReadAt, state.notNowAt].map((t) => (t ? new Date(t).getTime() : -Infinity)));
  return now.getTime() - last >= NUDGE_DAYS * DAY_MS;
}

/** "today", "yesterday", "5 days ago", by calendar days where you are. */
export function daysAgo(at: string, now: Date): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = Math.round((day(now) - day(new Date(at))) / DAY_MS);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}
