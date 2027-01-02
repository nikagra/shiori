import { DEFAULT_NEWS, type NewsChange, type NewsState } from '../shared/news';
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

/** A story read, a "Not now" on Today's line, or the reminder on or off (a NewsChange, checked here). */
export async function changeNews(db: D1Database, body: unknown, now: Date): Promise<NewsState> {
  const c = (body ?? {}) as Record<string, unknown>;
  const change: NewsChange | null =
    c.read === true ? { read: true } : c.notNow === true ? { notNow: true } : typeof c.weeklyReminder === 'boolean' ? { weeklyReminder: c.weeklyReminder } : null;
  if (!change) throw new AppError(400, 'send read, notNow or weeklyReminder');
  const state = await getNews(db);
  if ('read' in change) return save(db, { ...state, lastReadAt: iso(now) }, now);
  if ('notNow' in change) return save(db, { ...state, notNowAt: iso(now) }, now);
  return save(db, { ...state, weeklyReminder: change.weeklyReminder }, now);
}
