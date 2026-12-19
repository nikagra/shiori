-- Verb pairs and other pairs of words you keep apart (Mikita, 17-19 Dec 2026;
-- plan: https://claude.ai/artifact/6WHHpxipHtqr3MM43yRHpz). A pair is learned
-- as one unit, always in its order: jidoushi first, then tadoushi (開く・開ける).
-- Each side holds its own verb (spelling, kana, dictionary entry, meaning), so
-- making a pair adds nothing to a list; a word of yours with the same entry is
-- shown as the same verb. Pairs are grouped in sets you define, as a class's
-- pairs for a test.

CREATE TABLE pair_sets (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE pairs (
  id INTEGER PRIMARY KEY,
  -- transitivity: jidoushi then tadoushi; direction: the giving side first
  -- (貸す・借りる); confusable: two words that look or sound alike.
  kind TEXT NOT NULL DEFAULT 'transitivity' CHECK (kind IN ('transitivity', 'direction', 'confusable')),
  first_kanji TEXT,
  first_kana TEXT NOT NULL,
  first_seq INTEGER,                 -- JMdict entry number, or NULL
  first_meaning TEXT NOT NULL,
  second_kanji TEXT,
  second_kana TEXT NOT NULL,
  second_seq INTEGER,
  second_meaning TEXT NOT NULL,
  hook TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX pairs_first_seq ON pairs (first_seq);
CREATE INDEX pairs_second_seq ON pairs (second_seq);

CREATE TABLE pair_set_pairs (
  set_id INTEGER NOT NULL REFERENCES pair_sets (id),
  pair_id INTEGER NOT NULL REFERENCES pairs (id),
  position INTEGER NOT NULL,
  PRIMARY KEY (set_id, pair_id)
);
CREATE INDEX pair_set_pairs_pair ON pair_set_pairs (pair_id);

-- Sentences for one side of a pair, as a school test gives them: the
-- sentence with ＿＿ where the verb goes, an English hint for the form wanted
-- ("decided"), and the answer in that form (決めた).
CREATE TABLE pair_sentences (
  id INTEGER PRIMARY KEY,
  pair_id INTEGER NOT NULL REFERENCES pairs (id),
  side TEXT NOT NULL CHECK (side IN ('first', 'second')),
  sentence TEXT NOT NULL,
  hint TEXT,
  answer TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX pair_sentences_pair ON pair_sentences (pair_id);

-- Mikita's own list of 53 pairs (sent 19 Dec 2026), the first set.
INSERT INTO pair_sets (id, name, position, created_at, updated_at)
  VALUES (1, 'My pairs', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT INTO pairs (id, kind, first_kanji, first_kana, first_seq, first_meaning, second_kanji, second_kana, second_seq, second_meaning, created_at, updated_at)
  SELECT column1, 'transitivity', column2, column3, column4, column5, column6, column7, column8, column9,
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM (VALUES
  (1, '並ぶ', 'ならぶ', 1508380, 'to line up', '並べる', 'ならべる', 1508390, 'to line (things) up'),
  (2, '生まれる', 'うまれる', 1378690, 'to be born', '生む', 'うむ', 1588410, 'to give birth'),
  (3, '入る', 'はいる', 1465590, 'to enter', '入れる', 'いれる', 1465610, 'to put in'),
  (4, '決まる', 'きまる', 1591420, 'to be decided', '決める', 'きめる', 1254180, 'to decide'),
  (5, '乗る', 'のる', 1355120, 'to get on', '乗せる', 'のせる', 1600270, 'to give a ride, to place on'),
  (6, '乾く', 'かわく', 1209650, 'to get dry', '乾かす', 'かわかす', 1209630, 'to dry'),
  (7, '揺れる', 'ゆれる', 1545710, 'to shake, to sway', '揺らす', 'ゆらす', 1545640, 'to rock, to shake'),
  (8, '見える', 'みえる', 1259140, 'to be visible', '見る', 'みる', 1259290, 'to see'),
  (9, '直る', 'なおる', 2846390, 'to get fixed', '直す', 'なおす', 1599390, 'to fix'),
  (10, '返る', 'かえる', 1512150, 'to come back', '返す', 'かえす', 1512130, 'to return (something)'),
  (11, '上がる', 'あがる', 1352290, 'to rise', '上げる', 'あげる', 1352320, 'to raise'),
  (12, '開く', 'あく', 1586270, 'to open', '開ける', 'あける', 1202450, 'to open (something)'),
  (13, '消える', 'きえる', 1350040, 'to go out, to vanish', '消す', 'けす', 1350110, 'to turn off, to erase'),
  (14, '閉まる', 'しまる', 1436560, 'to be shut', '閉める', 'しめる', 1508590, 'to shut'),
  (15, '点く', 'つく', 1441400, 'to come on (a light)', '点ける', 'つける', 1610400, 'to turn on'),
  (16, '分かれる', 'わかれる', 1606600, 'to split', '分ける', 'わける', 1503000, 'to divide'),
  (17, '切れる', 'きれる', 1384860, 'to break, to run out', '切る', 'きる', 1384830, 'to cut'),
  (18, '聞こえる', 'きこえる', 1591150, 'to be audible', '聞く', 'きく', 1591110, 'to hear, to listen'),
  (19, '変わる', 'かわる', 1510790, 'to change', '変える', 'かえる', 1510650, 'to change (something)'),
  (20, '集まる', 'あつまる', 1333550, 'to gather', '集める', 'あつめる', 1333560, 'to collect'),
  (21, '終わる', 'おわる', 1589600, 'to end', '終える', 'おえる', 1332760, 'to finish'),
  (22, '当たる', 'あたる', 1448810, 'to be hit, to win', '当てる', 'あてる', 1448860, 'to hit, to guess'),
  (23, '届く', 'とどく', 1457200, 'to arrive, to reach', '届ける', 'とどける', 1457210, 'to deliver'),
  (24, '良くなる', 'よくなる', 2029460, 'to get better', '良くする', 'よくする', 2257610, 'to improve'),
  (25, '出る', 'でる', 1338240, 'to go out', '出す', 'だす', 1338180, 'to take out'),
  (26, '気がつく', 'きがつく', 1591050, 'to notice', '気をつける', 'きをつける', 1591990, 'to be careful'),
  (27, '汚れる', 'よごれる', 1179005, 'to get dirty', '汚す', 'よごす', 1178960, 'to make dirty'),
  (28, '沸く', 'わく', 1606680, 'to boil', '沸かす', 'わかす', 1501660, 'to boil (water)'),
  (29, '掛かる', 'かかる', 1207590, 'to hang, to take (time)', '掛ける', 'かける', 1207610, 'to hang, to spend'),
  (30, '壊れる', 'こわれる', 1199900, 'to break', '壊す', 'こわす', 1199890, 'to break (something)'),
  (31, '止まる', 'とまる', 1310620, 'to stop', '止める', 'とめる', 1310670, 'to stop (something)'),
  (32, '倒れる', 'たおれる', 1445790, 'to fall over', '倒す', 'たおす', 1445770, 'to knock down'),
  (33, '割れる', 'われる', 1208020, 'to break, to crack', '割る', 'わる', 1208000, 'to break, to split'),
  (34, '破れる', 'やぶれる', 1471210, 'to tear', '破る', 'やぶる', 1471200, 'to tear (something)'),
  (35, '折れる', 'おれる', 1385920, 'to snap, to fold', '折る', 'おる', 1385910, 'to break, to fold'),
  (36, '起きる', 'おきる', 1223640, 'to get up, to happen', '起こす', 'おこす', 1223660, 'to wake (someone), to cause'),
  (37, '降りる', 'おりる', 1589500, 'to get off, to come down', '下ろす', 'おろす', 1589580, 'to take down, to drop off'),
  (38, '落ちる', 'おちる', 1548550, 'to fall', '落とす', 'おとす', 1589260, 'to drop'),
  (39, '付く', 'つく', 1495740, 'to be attached', '付ける', 'つける', 1495770, 'to attach'),
  (40, '外れる', 'はずれる', 1203310, 'to come off, to miss', '外す', 'はずす', 1203270, 'to remove'),
  (41, '動く', 'うごく', 1451210, 'to move', '動かす', 'うごかす', 1451170, 'to move (something)'),
  (42, '建つ', 'たつ', 1597045, 'to be built', '建てる', 'たてる', 1257330, 'to build'),
  (43, '続く', 'つづく', 1405790, 'to continue', '続ける', 'つづける', 1405800, 'to keep (doing)'),
  (44, '見つかる', 'みつかる', 1604550, 'to be found', '見つける', 'みつける', 1604570, 'to find'),
  (45, '無くなる', 'なくなる', 1529550, 'to be lost, to run out', '無くす', 'なくす', 1529530, 'to lose'),
  (46, '減る', 'へる', 1263120, 'to decrease', '減らす', 'へらす', 1263110, 'to reduce'),
  (47, '下がる', 'さがる', 1184160, 'to go down', '下げる', 'さげる', 1184170, 'to lower'),
  (48, '流れる', 'ながれる', 1552140, 'to flow', '流す', 'ながす', 1552120, 'to let flow, to wash away'),
  (49, '無駄になる', 'むだになる', 2796260, 'to be wasted', '無駄にする', 'むだにする', 1012380, 'to waste'),
  (50, '売れる', 'うれる', 1473960, 'to sell (well)', '売る', 'うる', 1473950, 'to sell'),
  (51, '成る', 'なる', 1375610, 'to become', '為る', 'する', 1157170, 'to make (into)'),
  (52, '残る', 'のこる', 1304510, 'to remain', '残す', 'のこす', 1600260, 'to leave (behind)'),
  (53, '止む', 'やむ', 1310640, 'to stop (rain etc.)', '止める', 'やめる', 1310680, 'to quit'));
INSERT INTO pair_set_pairs (set_id, pair_id, position) SELECT 1, id, id FROM pairs ORDER BY id;
