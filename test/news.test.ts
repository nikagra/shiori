import { describe, expect, it } from 'vitest';
import { daysAgo, DEFAULT_NEWS, nudgeDue } from '../shared/news';
import { changeNews, getNews } from '../worker/news';
import { createTestDb } from './d1';

const now = new Date('2027-01-10T20:00:00Z');
const daysBefore = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

describe('easy news', () => {
  it("says so on Today only after a week without a story or a 'Not now'", () => {
    expect(nudgeDue(DEFAULT_NEWS, now)).toBe(true);
    expect(nudgeDue({ ...DEFAULT_NEWS, lastReadAt: daysBefore(6) }, now)).toBe(false);
    expect(nudgeDue({ ...DEFAULT_NEWS, lastReadAt: daysBefore(7) }, now)).toBe(true);
    expect(nudgeDue({ ...DEFAULT_NEWS, lastReadAt: daysBefore(20), notNowAt: daysBefore(2) }, now)).toBe(false);
    expect(nudgeDue({ ...DEFAULT_NEWS, notNowAt: daysBefore(8) }, now)).toBe(true);
    expect(nudgeDue({ ...DEFAULT_NEWS, weeklyReminder: false }, now)).toBe(false);
  });

  it('says when the last story was, by calendar days', () => {
    const local = new Date(2027, 0, 10, 9);
    expect(daysAgo(new Date(2027, 0, 10, 1).toISOString(), local)).toBe('today');
    expect(daysAgo(new Date(2027, 0, 9, 23).toISOString(), local)).toBe('yesterday');
    expect(daysAgo(new Date(2027, 0, 4, 12).toISOString(), local)).toBe('6 days ago');
  });

  it('keeps a story read, a Not now and the reminder, and nothing else', async () => {
    const db = createTestDb();
    expect(await getNews(db)).toEqual(DEFAULT_NEWS);
    await changeNews(db, { read: true }, now);
    await changeNews(db, { notNow: true }, new Date('2027-01-11T08:00:00Z'));
    expect(await changeNews(db, { weeklyReminder: false }, now)).toEqual({
      lastReadAt: now.toISOString(),
      notNowAt: '2027-01-11T08:00:00.000Z',
      weeklyReminder: false,
    });
    expect(await getNews(db)).toMatchObject({ weeklyReminder: false, lastReadAt: now.toISOString() });
    await expect(changeNews(db, { weeklyReminder: 'yes' }, now)).rejects.toThrow('send read, notNow or weeklyReminder');
    await expect(changeNews(db, null, now)).rejects.toMatchObject({ status: 400 });
  });
});
