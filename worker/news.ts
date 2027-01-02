import { DEFAULT_NEWS, type NewsState } from '../shared/news';
import { AppError, iso } from './db';

// Easy news (shared/news.ts): only when you last read a story, the last
// "Not now" on Today and whether Today reminds you. No story is stored.

export async function getNews(db: D1Database): Promise<NewsState> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'news'").first<{ value: string }>();
  return row ? { ...DEFAULT_NEWS, ...(JSON.parse(row.value) as Partial<NewsState>) } : DEFAULT_NEWS;
}

async function save(db: D1Database, state: NewsState, now: Date): Promise<NewsState> {
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('news', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(JSON.stringify(state), iso(now))
    .run();
  return state;
}

export type NewsChange = { read: true } | { notNow: true } | { weeklyReminder: boolean };

/** A story read, a "Not now" on Today's line, or the reminder on or off. */
export async function changeNews(db: D1Database, change: unknown, now: Date): Promise<NewsState> {
  const c = (change ?? {}) as Record<string, unknown>;
  const state = await getNews(db);
  if (c.read === true) return save(db, { ...state, lastReadAt: iso(now) }, now);
  if (c.notNow === true) return save(db, { ...state, notNowAt: iso(now) }, now);
  if (typeof c.weeklyReminder === 'boolean') return save(db, { ...state, weeklyReminder: c.weeklyReminder }, now);
  throw new AppError(400, 'send read, notNow or weeklyReminder');
}
