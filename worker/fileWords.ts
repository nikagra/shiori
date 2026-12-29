import { haveWord, type FileWord, type FileWordShown } from '../shared/fileWords';

// A file's words (a listening question's, a chapter's) with the word you
// have for each, whatever its status, and a list it's in: `preferList` when
// it's there, else the first by name.

export async function withYours<W extends FileWord>(db: D1Database, words: W[], preferList: string): Promise<(W & Pick<FileWordShown, 'mine'>)[]> {
  if (!words.length) return [];
  const mine = await db
    .prepare(
      `SELECT w.kana, w.kanji, l.name FROM words w LEFT JOIN list_words lw ON lw.word_id = w.id LEFT JOIN lists l ON l.id = lw.list_id
       WHERE w.kana IN (SELECT value FROM json_each(?1)) ORDER BY w.id, l.name = ?2 COLLATE NOCASE DESC, l.name`,
    )
    .bind(JSON.stringify([...new Set(words.map((w) => w.reading))]), preferList)
    .all<{ kana: string; kanji: string | null; name: string | null }>();
  return words.map((w) => {
    const have = mine.results.find((m) => haveWord(w, m));
    return { ...w, mine: have ? { listName: have.name } : null };
  });
}
