// The class's N4 kanji, lesson by lesson (Mikita's handouts, 3 Dec 2026):
// ten kanji a lesson, twenty lessons, 200 kanji. Since 8 Dec they live in the
// database as the starting course, "Sakura N4" (migration 0009, which ends
// with SAKURA_N4_SEED word for word; a test checks). This file only makes
// that course: once it exists you change it in the app.

export interface KanjiLesson {
  lesson: number;
  theme: string;
  kanji: string;
}

export const KANJI_LESSONS: readonly KanjiLesson[] = [
  { lesson: 1, theme: '住所 Address', kanji: '住所京都府県市区町村' },
  { lesson: 2, theme: '形容詞 Adjectives 1', kanji: '明暗遠近強弱重軽太細' },
  { lesson: 3, theme: '形容詞 Adjectives 2', kanji: '特別有便利不切元好急' },
  { lesson: 4, theme: '形容詞 Adjectives 3', kanji: '低広短良悪正変赤青黒' },
  { lesson: 5, theme: '趣味 Hobby', kanji: '映画音楽歌写真旅世界' },
  { lesson: 6, theme: '仕事 Work', kanji: '仕事銀員医者働屋産業' },
  { lesson: 7, theme: '自然 Nature', kanji: '林森地池海洋雪光台風' },
  { lesson: 8, theme: '季節 Seasons', kanji: '季節春夏秋冬暑寒暖涼' },
  { lesson: 9, theme: '体 Body', kanji: '体頭顔首心声病薬科内' },
  { lesson: 10, theme: '時 Time', kanji: '朝昼夜夕方晩計曜以度' },
  { lesson: 11, theme: '動詞 Verbs 1', kanji: '止歩走起持待借貸始終' },
  { lesson: 12, theme: '家族 Family', kanji: '家族私自親両兄弟姉妹' },
  { lesson: 13, theme: '生活 Everyday life', kanji: '活回主色形品民服犬同' },
  { lesson: 14, theme: '食べ物 Food', kanji: '米料理肉鳥野菜茶飯味' },
  { lesson: 15, theme: '部首 Radicals', kanji: '代使作化信進送返洗注' },
  { lesson: 16, theme: '場所 Places', kanji: '場建物院館堂室工図号' },
  { lesson: 17, theme: '交通 Traffic', kanji: '交通動乗降運転帰発着' },
  { lesson: 18, theme: '学校 School 1', kanji: '漢字文教勉習英考研究' },
  { lesson: 19, theme: '学校 School 2', kanji: '問題試験質合答用紙意' },
  { lesson: 20, theme: '動詞 Verbs 2', kanji: '引開閉去死集知売説思' },
];

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`;

/**
 * Makes the Sakura N4 course with its twenty lessons and their kanji. Its
 * words come from the kanji test's list (settings 'kanji_test'), or else the
 * first list with "kanji" in its name. Migration 0009 ends with it, word
 * for word, and a reset for end-to-end tests runs it again.
 */
export const SAKURA_N4_SEED = [
  `INSERT INTO kanji_courses (name, list_id, position, created_at, updated_at) VALUES ('Sakura N4',
  COALESCE(
    (SELECT l.id FROM lists l JOIN settings s ON s.key = 'kanji_test' WHERE l.id = json_extract(s.value, '$.listId')),
    (SELECT id FROM lists WHERE name LIKE '%kanji%' ORDER BY id LIMIT 1)),
  1, ${NOW}, ${NOW});`,
  `INSERT INTO kanji_lessons (course_id, position, label, title, created_at, updated_at) VALUES\n${KANJI_LESSONS.map(
    (l) => `  ((SELECT id FROM kanji_courses WHERE name = 'Sakura N4'), ${l.lesson}, '${l.lesson}', ${quote(l.theme)}, ${NOW}, ${NOW})`,
  ).join(',\n')};`,
  `INSERT INTO kanji_lesson_kanji (lesson_id, course_id, literal, position) VALUES\n${KANJI_LESSONS.flatMap((l) =>
    [...l.kanji].map(
      (k, i) =>
        `  ((SELECT id FROM kanji_lessons WHERE label = '${l.lesson}' AND course_id = (SELECT id FROM kanji_courses WHERE name = 'Sakura N4')), (SELECT id FROM kanji_courses WHERE name = 'Sakura N4'), '${k}', ${i + 1})`,
    ),
  ).join(',\n')};`,
].join('\n');
