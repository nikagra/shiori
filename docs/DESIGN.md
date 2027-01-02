# Shiori design

How Shiori works and why. For where the project stands and what comes next,
see [PLAN.md](PLAN.md).

## Goal

A personal Japanese app for one learner moving from N5 to N4 (kanji around
N4). It covers two things:

1. **Vocabulary**: words learned on small, fixed pages, where a word's position
   and its neighbours act as memory anchors. Spaced retrieval then keeps them
   alive. Words come from manga, books, school and Renshuu.
2. **Grammar map**: one coherent structure for grammar points that were
   learned in isolation (Grammar map below).

## Principles

- **Study vectors stay separate** (an idea taken from Renshuu). Vocabulary
  grades measure vocabulary only. Not being able to read a kanji is a kanji
  problem, so a furigana peek counts against that kanji, not against the
  word's grade.
- **Honest grading.** Help lowers the grade it can earn. Peeking at the page
  grid during review caps the grade at Hard. Typed kana answers are checked,
  and a typo can be counted as correct only by an explicit tap.
- **Position is a cue that fades on purpose.** A page is drilled in grid order
  first, then shuffled, then left to FSRS.
- **Phone first.** The app is installable to the iPhone home screen and works
  with the Japanese keyboard. A laptop works too.
- **No paid services.** Audio uses the device's own Japanese voices.

## The learning loop

```
Renshuu export ─► import (unverified)
                   │
                   ▼
        Check pass: one recall per word
          │ knew it               │ didn't
          ▼                       ▼
     FSRS review            inbox ─► page (10/12/15 words, 3-column grid)
                                       │ step 1: grid order, jp→en then en→jp
                                       │ step 2: shuffled, positions only
                                       ▼
                                  graduated ─► FSRS review (first one next day)
```

### Import (`shared/renshuu.ts`)

The app parses both Renshuu export formats: Basic (`漢字/かな - meanings`) and
Custom (all fields, with POS and mastery). Words are deduplicated on
`(kana, kanji)`. In the Custom format, a mastery of `--` or `255` counts as
unknown, and a line without one is still Custom: each line is read by its
own shape (`かな 漢字 漢字/かな`), so a Godan verb's "Godan verb - く" isn't
taken for a Basic line's " - " (16 Dec). A Basic line whose reading has Latin
letters is reported, not imported. Every imported word starts as `unverified`.

Every new word is then looked up in the dictionary (see Dictionary below).
Your meanings stay as imported: the dictionary only adds the link, readings
per kanji and the "usually written in kana" note.

### Check pass (Triage screen)

Each imported word gets one recall attempt. "From list" picks one list to
check (remembered on the device), or all lists by priority: a focused list
first, then by weight, paused lists last (`triageNext`). Within a list, words
with the lowest Renshuu mastery come first; words with unknown mastery sit in
the middle. "I knew it" sends the word to review. Otherwise the word goes to
the inbox, where it waits for a page. When the chosen list is done, the check
moves on to all lists.

### Lists (`shared/lists.ts`, Lists screen)

A word can be in several lists (Mikita, 9 Dec 2026: "Word progress is a
property of a user and dictionary, not list"). It's one word with one
status and one set of cards, whichever list shows it: learned once, it's
learned in each. Importing a word you have into another list puts it there
too (`list_words`, the import says how many joined); so does "Add to list"
in the dictionary, and the word's lists can be ticked in its editor and
under its dictionary entry (WordLists). A word stays in at least one list,
and in the list of the unfinished page it's on (the server's `fixedLists`,
which the checkboxes follow). An archived list takes no words, as before.

The list that **paces** a word (`words.list_id`: its share of new review
cards) is the first it came in with, then the list of each page it's put
on (a swap or a deleted page doesn't change it back). A word paced by an
archived list is paced by an open list it's in, once there is one, as an
archived list gets no new cards. The check pass's priority and Home's
leeches by list go by the pacing list too.

The app starts with Manga, Books, School and Other; Lists adds, renames,
merges (a word in both is in the merged list once), archives and deletes
them (only a list with no words at all, set-aside ones included, can be
deleted). A word is checked while any of its lists is open. Names are
unique, ignoring the case of Latin letters. `words.source_list` keeps the
name the word was imported under, as history.

Each list has its own pace:

| Setting | What it does |
|---|---|
| Weight (Low 1, Normal 2, High 4) | The list's share of new pages and of today's new review cards |
| Weekly target (optional, pages a week) | Until it's met (pages started in the last 7 days), "Pick for me" takes this list first |
| Pause | No new pages from "Pick for me" and no new review cards. You can still start a page from it by hand |
| Focus until a date | Before a test: "Pick for me" takes this list first, and its weight counts `FOCUS_BOOST` (3) times for new cards. One list at a time; it ends by itself after the date |
| Archive | No new pages (not even by hand) and no new review cards. Hidden from import and the check pass, and its words to check or waiting leave the counts on Today and Words (unless they're in an open list too). Its learned words still come up for review |

- **One list per page**, so the word group stays a clean memory anchor
  (a learned word put in other lists later leaves its page as it was). A
  word in several lists goes on the first page any of them makes, in the
  order it joined each list. "New page" asks which list. "Pick for me" (`pickList`) takes a focused list
  first, then the list furthest behind its weekly target, then the list with
  the fewest pages in the last 28 days for its weight.
- **New review cards** (`shareNewCards`): today's `TYPING_CARDS_PER_DAY`
  (10) are handed out one at a time to the list furthest below its share
  (cards so far today ÷ weight). A list that runs out of new cards passes its share on, so
  the budget isn't wasted.
- **Due reviews always come**, from every list, paused and archived ones too.
  FSRS stays per card: memory doesn't care which list a word came from.

### A list's words (`shared/wordSearch.ts`, ListWords, WordFilter)

Each list opens to its words (`#/lists/<id>`), in the order they came in (a word put back to relearn on a page moves first).

- **Search**: one box for kana, romaji, kanji or meaning. Katakana and
  hiragana match each other. Kana or kanji match the written form and the
  reading. Latin letters are first a meaning (the core meaning, then the
  other senses, whole words first) and then romaji, because English often
  reads as kana too ("home" is ほめ, "cat" starts か): only a reading that is
  exactly the romaji comes before the meanings. Unfinished romaji matches
  the start of a reading: "tab" finds たべる, and "kan" finds かな as well
  as かんじ.
- **Filters** by state: to check, waiting, on a page, learned, set aside.
- **Edit** the kanji, kana (romaji turns into kana) and core meaning. The
  imported senses stay. Kanji and kana must stay unique across all lists.
- **Lists** it's in, to tick (moving is putting it in one and taking it out
  of the other), **set aside** (out of the check pass, pages and
  review; cards and history kept), **bring back** (to review if it has
  cards, otherwise to the check pass) and **delete** (with its cards,
  reviews and furigana peeks; a learned page keeps its other words).
- **Check again** undoes a check pass answer: its cards and the check's log
  row go, and the word is unchecked. Only while it has no page and no real
  reviews; after that, Again in review is the honest way back.
- A word on an unfinished page can only be edited and put in or taken out
  of its other lists, so the page keeps its words and its list. Deleting a word in several lists
  deletes it from all of them (the confirm says so).

### Dictionary (`shared/dictionary.ts`, `shared/deinflect.ts`, `worker/dict.ts`, Dictionary, DictSearch, AddToList)

- **Data.** English JMdict from
  [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) with
  per-kanji readings from
  [JmdictFurigana](https://github.com/Doublevil/JmdictFurigana), both CC
  BY-SA 4.0 (credits in Settings › Dictionary). The releases loaded are
  pinned in `dict-sources.json`. About 219k entries, 22.6k of them common.
- **Storage.** Its own D1 database, `shiori-dict` (binding `DICT`,
  `dict-migrations/`), so backups stay small and it can be dropped and
  loaded again at any time. `entries` holds one JSON row per entry
  (`DictEntry` in `shared/dictEntry.ts`); its id is the search order,
  common words first. `entries_fts` is a contentless FTS5 index over the
  written forms and readings, the meanings, and JMdict's entry number
  (`seq`, which stays the same across versions, so words store that).
  `meta` records the version and which chunks are loaded.
- **Loading.** `npm run dict:download` fetches the pinned releases into
  `.dict-data/`, `npm run dict:build` writes SQL chunks of 5,000 entries
  (common first), and `npm run dict:load` loads the chunks not loaded yet
  (`--remote` for Cloudflare). A chunk costs about two row writes per
  entry, and the free plan allows 100,000 a day, so `--remote` stops at a
  budget (90,000 by default). The **Dictionary** workflow
  (`.github/workflows/dictionary.yml`) runs this every night until the
  dictionary is complete: 8 chunks a night, so six nights; common words are
  in after the first. The limit is per account and per UTC day, so a run
  by hand on the same day as the nightly one can go over it. A chunk that fails halfway is simply loaded again. A new version
  needs `--fresh` (drops it and loads everything again) after changing
  `dict-sources.json`.
- **Search** (`searchSteps`, `searchRank`): kana match hiragana and katakana
  alike; romaji (one word) is read as kana and as English; English matches
  a phrase first ("to go"), then every word, the last one as a prefix when
  it has three letters or more.
  Ranking: an exact form or reading, then a meaning that is exactly the
  query (as the first meaning first), then forms that start with it.
  JMdict has no frequency ranks, so ties go to common words, then words
  written with N5/N4 kanji or in hiragana (食べる before 喫する for "eat",
  家 before ハウス for "house").
- **Inflected forms** (`shared/deinflect.ts`): a Japanese search (or
  romaji, one word) is also read back to dictionary forms, Yomichan-style:
  rules strip one ending at a time (食べたくなかった → 食べたくない, past
  → 食べたい, negative → 食べる, want to), at most five steps. Covered:
  ない, ず, た, て, たら, ば, ます and its past and negative, ましょう, たい,
  よう, potential, passive, causative, ないで, ている / てる, い-adjective
  く / かった / くない / くて / ければ, for ichidan, godan (by last kana,
  行く's own 行った, polite くださいます), する (also 勉強した, which JMdict
  files as 勉強 with `vs`) and 来る. Rare irregulars (問うた) aren't. A
  candidate counts only when an entry has that form and the right part of
  speech (`posFits`), so 降た finds nothing. The result says how
  ("食べた is 食べる: past."). Japanese input ranks them right after exact
  forms; romaji ranks them after English meanings, since "kite" (きて) is
  likelier the toy than 来る. Word parts use the same endings for a verb
  ending a compound (入れず → 入れる), without the part of speech check.
- **The dictionary sheet** (`src/components/DictSheet.tsx`; Mikita, 3 and
  17 Dec): a link to the dictionary or a kanji's page (the search icon, a
  kanji on a review card, a kanji panel in kanji review, test
  practice and a batch check (Mikita, 26 Dec), a hook's parts) opens it in a sheet over the
  screen you're on, a side panel on the laptop, so a review or a drill
  waits underneath on the same card. The sheet keeps its own trail of
  places (`Place`: the search keeps what you typed with `replace`, a
  kanji's Back is `back`); its links move within it, a link anywhere else
  closes it and goes there, and so does any change of address. While it's
  open, the screen's keys (`useKeys`) rest. Escape, × or a tap outside
  closes it. On the dictionary's own page (`#/dict`, `#/kanji/構`) its links
  stay pages, and Add many words is always a page.
- **The Dictionary screen** (`#/dict`; the search icon and other
  dictionary links open it in the sheet above; the Words screen's "Add words"; a list's "Add a word" opens `#/dict?list=<id>`, which is
  also the list Add to list starts on; otherwise it's the last list you
  added to from the Dictionary on its own; old `#/add`
  links still work): look up first, add second (Mikita, 28 Oct). The query
  stays in the address (`?q=`), so Back from an entry returns to the
  results. As on jisho, a search runs on Enter (or Search), not as you
  type, and then selects the word, so the next one types over it; the box
  also opens focused with its text selected (Mikita, 16 Nov and 2 Dec). A part's entry keeps the
  entries you came through in `?from=`, so its back link goes one step,
  "‹ 夜明け", with the results a tap away (16 Nov). Results open the
  entry page, `#/dict/<seq>`, laid out like jisho's: the word with readings over every kanji, audio, common badge,
  other spellings, "usually written in kana", a compound's parts (each a
  link to its entry), and every meaning. If you have the word, it says
  where ("You have 食べる in Manga, waiting") and links to it in its list
  (`#/lists/<id>?word=<word id>` opens it); otherwise **Add to list** shows the
  list, spelling, kana-only and meaning to learn (the first sense's first
  glosses to start with). An added word waits for a page, since you looked
  it up because you didn't know it. A word usually written in kana is added
  in kana unless you untick that. A word's editor links to its entry, and
  a memory hook's parts link to theirs (not while the hook has unsaved
  text). The search icon starts a
  fresh search; remembered results show at once on Back and are fetched
  again, so "yours" badges stay right. Check is on the Words screen (under Study), and on Today
  while no words wait for a page.
- **Add many words** (`#/dict/many`, `shared/bulkAdd.ts`, AddMany; from
  the Dictionary, a list's "Add many" with `?list=`, and a kanji lesson's
  "Add many words" with `?lesson=`), after Renshuu's list tool (Mikita, 17
  Dec: far less clicking than one word at a time). Paste one word per line
  (kanji, kana, romaji or English; list markers such as "1.", "１．", "①"
  or "・", blank lines and repeats are left out, up to 100 words). Every
  line goes to the Dictionary's search, four at a time, and shows its
  best result, its whole meaning a tap away, and what will be added ("Adds する (in kana)", the spelling you
  typed where the entry has it, the first glosses as its meaning). "Pick
  another" lists the other results: open one to read it, then "Use this
  one". One button adds every ticked line, one at a time, through the same
  call as Add to list. A word you have for that entry joins this list with
  its progress, even in another spelling (為る for する); a word already
  in it is left as it is (unticked and greyed, unless you came from a
  lesson); two lines for the same entry (犬 and いぬ) add it once. So
  Shiori never keeps two copies, and Renshuu's "without duplicates" button
  isn't needed. From a lesson, the words, ones you had too, are linked to
  it, except words written with none of its kanji (the same rule,
  `lessonsUsing`, as an import into a lesson). Words done are unticked, so
  a second tap has nothing to go over again; if linking failed they stay
  ticked, to link on the next tap. Words past the 100 stay in the box for
  the next go. Starting again ("Change the words") drops answers still
  coming from the last look-up. No new API or data.
- **Matching your words** (`matchWord`): by written form and reading
  (katakana and hiragana alike; a kana-only word in Renshuu's kanji field
  counts as kana-only). When several entries share the spelling (コート:
  coat or court), the one sharing most meaning words with yours wins, then
  (for a word you write in kana) one usually written in kana, then the
  common one. Full-width letters count as plain ones (Ｔシャツ = Tシャツ). All 450 manga words match. Imports look their words up
  straight away (in batches of 100, to stay inside the Worker's limits);
  opening Home looks up any still waiting once per visit (words from before
  the dictionary, and words with no match while it was still loading), and
  Settings › Dictionary has "Look up my words". Editing a word's spelling
  looks it up again.
- **What a word keeps**: `dict_seq`, readings per kanji (`furigana`) when
  they spell the word as you have it, and `usually_kana`. Your meanings are
  never replaced; the word's editor shows the dictionary's meanings, with a
  button to copy the first one into yours, and lets you pick another entry
  or say none fits (that choice is kept, `DICT_CHOSEN`).
- **No match** is flagged in the check pass ("Not in the dictionary: check
  its spelling") once the whole dictionary is in, and in the word's editor
  ("not found yet" while it loads).

### Kanji (`shared/kanjiEntry.ts`, `worker/dict.ts`, KanjiPage, KanjiStrip)

A kanji is its own kind of entry, beside the dictionary's words (Mikita,
2 Dec, for the N4 kanji test), linked to words through the characters a
word is written with, so nothing has to be kept in sync.

- **Data.** KANJIDIC2 (English meanings, on and kun readings, strokes,
  classical radical, school grade, newspaper frequency) and KRADFILE (the
  parts a kanji is drawn with), both from jmdict-simplified's release
  pinned in `dict-sources.json`, EDRDG licence (CC BY-SA 4.0), credited in
  Settings › Dictionary. About 10,400 kanji, one JSON row each
  (`KanjiEntry`) in `shiori-dict`'s `kanji` table (`dict-migrations/0002_kanji.sql`).
  The radical shows as the kanji it stands for (75 → 木, from the Kangxi
  radicals block); there's no radical name table. KRADFILE writes some
  parts as a kanji containing them (化 for 亻, 乞 for 𠂉); they show as the
  part (`KRAD_STAND_INS`), also on the stand-in's own page (化: 亻 匕).
  々, 〆 and ヶ aren't kanji here (`isKanjiCharacter`): they have no entry.
- **Loading.** `dict:download` fetches both, `dict:build` writes kanji
  chunks `k001`, `k002`, … (most used first) after the word chunks, and
  `dict:load` loads them like the others: about two row writes per kanji
  (the row and its key). `meta` counts them apart (`kanji_chunks`), so the
  words count as complete (`dict_checked`, Settings) while kanji load.
  `kanji_version` names the KANJIDIC2 and KRADFILE releases
  (`kanjiSourcesVersion`); until the ones pinned in `dict-sources.json` are
  all in, `--status` says incomplete, so the nightly workflow loads them by
  itself, and a new release of either loads the kanji again without the
  words.
- **The kanji page** (`#/kanji/構`): the kanji large with its meanings,
  N5 or N4 from Shiori's own lists; kun readings (each a search for its word,
  かま.える → 構える) and on readings, each with audio; strokes, radical and
  parts (each a link when it has a page: 日 does, ⺌ doesn't); grade and frequency. Then your own
  memory hook for the kanji (study table `kanji`, migration `0007_kanji`,
  in backups), **your words written with it** (learned first, with list and
  state; a tap opens the word in its list), and **dictionary words starting
  with it** (common first, a prefix search on the index; "contains" needs
  the dictionary reload planned as stage 3). Back goes back.
- **Ways in.** A dictionary entry's head links each kanji, and "Kanji in
  this word" lists them with their first meanings and readings
  (`KanjiStrip`). The same strip is in a word's editor and the memory hook
  panel (on a page, or after a review miss). On a review answer its kanji open in
  the dictionary sheet, so the review waits underneath. A search with kanji in
  it shows the strip above the words; `#kanji` (構わない #kanji) shows only
  the kanji. With no kanji, `#kanji` finds kanji by reading (Mikita, 3 Dec):
  kou #kanji, こう #kanji or コウ #kanji lists the kanji read こう (an on
  reading, a whole kun reading, or a kun reading's part before the
  okurigana: かま for かま.える), most used first (`readsAs`,
  `kanjiByReading`, which scans the kanji table narrowed by `LIKE`).

- **Stroke order** (Mikita, 3 Dec, for writing practice; `shared/strokes.ts`,
  StrokeOrder): KanjiVG's file for the kanji (Ulrich Apel, CC BY-SA 3.0,
  credited in Settings), read from the jsDelivr CDN when shown, so nothing
  is loaded into a database. Its strokes are drawn one after another with
  their numbers, on the kanji page and (small, without numbers) after a
  Writing question's Show answer, for the kanji to write. It's folded away
  until opened (StrokeOrderDetails; Mikita, 3 Dec: shown by default it's
  too much), and fetched only then. Without a connection it says so.

### Kanji courses (`shared/kanjiCourse.ts`, `worker/kanjiCourses.ts`, KanjiCourses, KanjiLesson, WordKanjiLessons)

A course is a class's or a book's kanji in lessons (Mikita, 8 Dec 2026).
Migration `0009_kanji_courses` adds `kanji_courses` (a name and its word
list), `kanji_lessons` (number as the book writes it, "17" or "1-1", a
title and an optional group such as "Week 1"), `kanji_lesson_kanji` (the
kanji in order; a kanji is in one lesson of a course at most, but can be
in other courses) and `kanji_lesson_words` (links: words stay in their
lists, and lesson order doesn't hold anything back). It ends with the
Sakura N4 seed (`SAKURA_N4_SEED`, from `KANJI_LESSONS`), linked to the list
the kanji test used.

- **Kanji** are attached on the lesson page (typed or pasted kanji, each
  once; or a reading, こう or kou, showing the kanji read so), or from a
  kanji's page (Add to a lesson). Batches of three, the last taking two to
  four (`batches`), are worked out from the order each time.
- **Words** are linked from a word's editor (Kanji lessons: any lesson
  whose kanji it's written with, as many as you tick; a word stays in every
  lesson it's linked to, Mikita, 9 Dec), from a list at once (Link words
  to lessons, for words in no lesson of the course yet: `lessonFor` proposes the latest lesson among the
  word's kanji, as 図形 needs both 図 and 形 taught; you uncheck any that's
  wrong; after a link the rest start unchecked, so a second tap can't link
  the whole list, and Undo takes the last link back out), or by importing a Renshuu list into a lesson
  (`#/settings/import?lesson=5`: words with none of the lesson's kanji are
  left out and named). Deleting a word, list or course removes its links;
  merging lists keeps the course's list.
- **Batches** (phase 2, 9 Dec): each batch of a lesson is learned on its
  own screen (`#/kanji-lessons/5/batches/2`, KanjiBatch). Each kanji is
  introduced in turn: its strokes, its readings (KanjiFacts, with the ones
  the lesson's words use in bold, `usedReadings`: by the word's per-kanji
  furigana, else its kana), those words, your hook, a trace over a faint
  copy (DrawingPad's `ghost`) and a write from memory. Then a check
  (`checkQuestions`: up to two words a kanji, each read, written and among
  look-alikes; the meaning of a kanji no word asks about), run by the same
  KanjiGo as test practice (its answers don't go into Weakest first). Once
  every question of the whole check has been right (not ended early, and
  not a go through the missed ones), `kanji.introduced_at` is set for the batch's kanji (the first date
  stays). "I know these" on a lesson sets it for all its kanji, for a
  refresher; "Introduce them again" clears it, after a confirm, as a kanji
  is introduced once for every course. The words are the lesson's
  linked words, and the course list's words linked to no lesson. Editing a
  lesson's kanji is behind Edit kanji, so learning comes first.
- **Backups** carry the four tables. Restoring a backup from before them
  keeps the courses and lessons already in the database (on a fresh one,
  the starting course), without word links or a list; the list saved for
  the kanji test goes back on the course the next time its settings are
  saved.

### Kanji review (`shared/kanjiReview.ts`, `worker/kanjiReview.ts`, KanjiReview, Grades)

Phase 3 of the kanji learning path (Mikita, 8 Dec; built 13 Dec). An
introduced kanji is kept alive by FSRS along four separate sides, as
Renshuu does: **writing** (stroke order included), **meaning**, **on**
readings and **kun** readings. Each side is its own card (`kanji_cards`)
with its own schedule, graded by the same scheduler as words (`review`,
young cards capped the same way). Writing and meaning are one card each;
the readings are **one card per reading** (`sidesOf`): each on reading,
and each kun stem (`kunBoxes`), since a bare reading is a random sound
and a word is what anchors it (Mikita, 21 Dec: the goal is to recognise
and read words).

- **A side missed** (Again) comes back later in the session as practice,
  as a word does, and first you go over it once while the answer shows
  (Mikita, 24 Dec): a reading asked in a word is typed as the word
  (`TypeItOnce`, shared with word review), a reading asked alone is typed
  into its boxes again, and writing is traced once over a faint copy
  (the batch introduction's pad; Done once a stroke is drawn). The faint
  copy is drawn from the kanji's KanjiVG strokes, the shapes the stroke
  order shows, not a font (Mikita, 26 Dec; the font only until they load). A reading
  in a word is typed in kana, and one asked alone as its boxes take it
  (あか for あか.るい). A missed meaning only comes back: there is nothing
  to type for it.
- **A reading's hint**: "What does the word mean?" (or the kanji's meaning
  for a reading asked alone) caps the grade at Hard, as a word's page hint
  does (the grade buttons on the screen, `capForHint` on the server). After a reading in a word, the
  answer lists every kanji in the word (`KanjiStrip`), the one asked set
  apart, so a neighbour you don't know yet (過 in 過去) is explained; the
  asked kanji's readings stay hidden while one is still to be asked.
- **Readings asked** are the ones the kanji's lesson words use
  (`usedReadings`, the same words a batch introduction shows: the lesson's
  linked words and the course list's words in no lesson), unless one is
  switched on or off by hand on the kanji's page (`kanji_readings`), which
  wins (`askedReadings`). A kanji has an on (or kun) side only while it has
  such a reading to ask (`vectorsOf`); a side that goes away keeps its card,
  unasked. Without per-kanji furigana, a reading counts when its whole word
  shows in the kana (明るい: あか.るい, not あ.ける), failing that its stem
  and a kana of its okurigana's row (好き: す.く), affixes left out, and
  one inside another found (よ in よる) is that one. With furigana,
  readings sharing the stem are told apart by the kana after the kanji
  (夜明け: あ, then け, so あ.ける).
- **Cards are made when review needs them** (`today`): every side each
  introduced kanji should have and lacks gets a card, due now, or at the
  end of the study day for a kanji introduced during it. The batch (or "I
  know these") counts as the card's first review, as a page does for a
  word (`graduate`), so the first gaps grow 1, 2, 4, 8 days. A kanji
  introduced today (again, too) isn't asked until tomorrow. Linking a word
  that uses another reading adds that side the same way. Cards go in 11 to
  an INSERT (D1's 100 bound values). A reading card made where the kanji
  had one on (or kun) card for all its readings (before migration
  `0015_kanji_reading_cards`) starts with that card's schedule, and its
  history counts as theirs (`carried_from`), so they stay in review with
  their dates. Only the first run after the migration carries cards on (it
  makes every introduced kanji's reading cards at once); a reading that
  comes later starts as any new card, even where an old card of its kind
  sat unasked.
- **Today's kanji** (`pickToday`): the sides due before the day ends,
  grouped by kanji. Kanji already in review come first, the longest overdue
  first; then new kanji (no side reviewed yet) in the order they were introduced,
  up to `KANJI_NEW_PER_DAY` (10) a day less those started today. A side
  added to a kanji already in review doesn't count as new. `KANJI_PER_GO`
  (30) at a time, then Continue.
- **Asking** (`#/kanji-review`): one kanji at a time, its due sides in
  order. **Writing and the other sides come on different days**
  (`oneKindToday`; Mikita, 16 Dec): writing's prompt gives away a reading
  and a meaning (村 from そんちょう, village chief), and seeing the kanji
  gives away writing it. The kind asked today stays today's; else the
  one due first, the others on a tie, so a new kanji is seen before it is
  written; the other kind waits for a later day. Writing, while the kanji
  is hidden (one of its words in kana with the kanji boxed,
  `WritingPrompt`, and the word's meaning; the kanji's meanings when it
  has no words), on the drawing pad, then Show answer plays the stroke
  order and you mark yourself on shape and order together. The others,
  with the kanji shown: meaning (Show answer, self-marked), and each
  reading **read inside one of your words** that reads the kanji so
  (`wordFor`: 明るい for あか, 説明 for メイ), the kanji underlined, a
  different word each time where several fit (by the card's reviews). A
  word you know (in review, not a leech: learned on a page or known in the
  check) comes first, from any lesson or list; the kanji's lesson words
  you don't know yet only while none of those reads it so (Mikita, 22 Dec:
  pages are where words are learned, and a reading shouldn't wait on
  them). Which readings are asked still follows the lesson words. You
  type the whole word's reading, and the answer shows the word, its kana,
  meaning and the reading asked. The words listed with an answer leave out
  their kana while a reading side is still to come. Only a reading no word
  of yours uses (switched on by hand) is asked bare, a box per reading
  (`checkReadings`:
  hiragana for on is fine; a kun box per stem, `kunBoxes`, since the
  okurigana is the word's ending, not a reading of its own: 細 asks ほそ
  and こま, not ほそ.い, ほそ.る, こま.か and こま.かい, Mikita, 18 Dec; a kun
  box sits between the kanji and its ending when it has just one,
  明＿るい, and takes the stem or a whole word; only boxes with the same
  ending swap readings). A wrong typed
  answer counts as Again (with "It was a typo"). Each side is graded on its
  own with the grade buttons word review uses (`GradeButtons`,
  `AgainButton`). Sides missed come back later in the session as practice,
  not graded, as in word review. Logged in `kanji_review_log`.
- **Ways in**: Today's daily review counts the kanji due and goes on to
  them after the words; "Only kanji" starts them alone, once a kanji is
  introduced (`/api/kanji-review/count`). The kanji's page has an In review
  card: when each side comes back, and each reading ticked when it's asked,
  with why (your words, on or off by hand).
- Not yet: kanji leeches, and a lesson's or a test's kanji reviewed on
  their own.

### Kanji test practice (`shared/kanjiTest.ts`, `shared/kanjiLessons.ts`, `worker/kanjiTest.ts`, KanjiTest, KanjiQuestion)

Practice for the class's N4 kanji test (about 16 Dec 2026), the way it
asks: part 1 gives a word in kanji and asks its reading, part 2 gives the
reading and asks for the kanji, and the class practises picking the right
kanji among look-alikes. It sits beside review, not in it: nothing goes to
FSRS (kanji cards come after the test).

- **The test set** is a kanji course's lessons (picked on the screen when
  there are several; Sakura N4, the class's 200 kanji, to begin with). Each
  kanji is Now or
  Later (tap it; `kanji.later`); a whole lesson can be put off at once.
- **Questions come from your words**: the course's list (picked under
  "Words from"; Sakura Kanji Vocab) and the words linked to its lessons
  from any list (a linked word is asked when any of its lessons is picked),
  its words written with a Now kanji of the lessons you pick. Each such
  word gives a **Reading** question (typed and checked like review; a miss
  names the detail the test's wrong choices turn on: dakuten, small っ,
  small ゃゅょ, a long vowel, `readingTraps`), a **Writing** question (the
  word with the kanji you should know as boxes under their reading and
  its other kanji written out with theirs (`kanjiToWrite`: the kanji
  asked, the test's Now kanji from any lesson, and, for kanji not on the
  test, the ones you know in Settings › Furigana; the test's Now/Later
  wins over that, Mikita, 3 Dec), `writingPrompt`, so you know which
  to write (Mikita, 3 Dec); write in the drawing pad's squares, one per
  kanji to write (DrawingPad: finger or mouse, Undo, Clear, kept after
  Show answer to compare; Mikita, 3 Dec, for practice in bed with only the
  phone; one kanji gets a square most of a phone's width, two share the
  width, a stroke past a square's edge selects nothing, and the squares
  start afresh if the number to write changes as your known kanji load,
  Mikita, 8 Dec), or on paper; Show answer, mark yourself) and a
  **Look-alikes** question (the word among up to three wrong spellings, of
  the kinds the 17 Dec test caught, one of each in turn: another word of
  yours as long and sharing a kanji (自動車 for 自転車, `neighbourFinder`);
  the word with its okurigana cut wrong (明かるい, 明い;
  `okuriganaVariants`), unless the dictionary accepts that spelling (終る;
  not one it marks search-only or irregular; none until the dictionary is
  loaded, `wrongOkurigana`);
  the word with one of its test kanji swapped for one that reads as the
  word reads it (会う → 合う, `readingSwaps`; only where the reading splits
  at that kanji), one with the same meaning (場 → 所), and, where those
  leave room, one drawn with the same parts (`similarKanji`). A kanji that
  reads and means the same is left out (降りる, 下りる are one word). Swaps
  come from the test, N5 and N4 kanji; the batch check asks it the same
  way. Each Now kanji gives a **Meaning** question (self-checked). Since
  readings are only asked through your words, readings you don't need stay
  out.
- **After an answer**, every kanji in the word shows with its meanings and
  readings (`KanjiStrip`; a tap opens the kanji in the dictionary sheet), not only the one asked: the asked ones
  are outlined, and each test kanji says its lesson ("Test L2", ", later"),
  since a word's other kanji are often on the test too (Mikita, 3 Dec). A
  missed look-alike adds the kanji you picked ("Your pick").
- **A go**: the kinds you pick, shuffled or **weakest first** (most misses
  over rights). Shuffled keeps one word's questions apart
  (`spreadQuestions`; Mikita, 1 Jan 2027: writing a word, then its
  look-alikes right after, asks nothing the second time): at least
  `SAME_WORD_GAP` (4) others between them to the end of the go, fewer only
  when the words can't be spread that far (`spreadGap`). A word is asked
  writing, then look-alikes, then reading: the writing and look-alike
  prompts show its kana, the reading prompt its kanji and every answer the
  whole word, so the hardest goes first while nothing has shown it. Since
  an answer shows all of a word's kanji with their readings, two words
  sharing a kanji are kept from sitting together too, where that costs no
  word its gap. The batch check and a go through the missed ones are
  ordered the same way; weakest first sorts the spread order by misses, so
  a word missed in all three kinds can still come back to back.
  A miss comes back after five others until it's right
  (`retryAt`, as in review; `retryPlace` moves it later while it would sit
  next to the same word's other question, or, at the end of the go, to the
  latest spot before that fits); only the first answer counts, kept per
  question in `kanji_practice` on the server. The end lists the missed
  kanji (each opens its page) with **Practise the missed ones**.
- **Questions per go** (20, 40 or all; per device, default 20; Mikita,
  8 Dec: 109 at once is a lot): a short go takes the questions most in
  need (`pickGo`: missed, then not answered yet, then right), so the next
  go picks up where the last left off. A go in progress is kept on the
  device as you answer (`shiori.kanjiTest.go`), so after End, leaving the
  screen or a reload **Continue (18 of 20 left)** carries on; finishing it
  or starting a new go forgets it. Going over a go's misses isn't kept, so
  it doesn't replace a go left unfinished.
- **Tests** (phase 3b; Mikita, 8 Dec): a course's tests, each a name, a
  date and the lessons it covers (`kanji_tests`, migration
  `0013_kanji_tests`, which turned the one test date kept until then into
  a test of the whole course). One or two lessons make a **lesson test**,
  more a **summary test**: the same thing with a different scope. Each
  shows its countdown and readiness: kanji introduced, words learned (in
  review) and questions answered right more often than missed
  (`lessonReadiness`, also under each lesson). **Prepare** picks its
  lessons; a new or edited test covers the lessons picked. Coming in, the
  lessons are the test asked for (`?test=`) or the nearest; with no test,
  every lesson, as before.
- **Ways in**: a Kanji test card on the Kanji screen (under Study), and on Today while a test is
  coming up, named and counting down to the nearest ("Test in 13 days");
  its link prepares for that test. The course is a setting (`kanji_test`);
  the list is the course's own.

### Pairs (`shared/pairs.ts`, `shared/pairReview.ts`, `shared/pairTest.ts`, `worker/pairs.ts`, `worker/pairReview.ts`, Pairs, PairEditor, PairGroup, PairReview, PairTest, WordPairs)

Mikita, 17-19 Dec 2026 ([plan](https://claude.ai/artifact/6WHHpxipHtqr3MM43yRHpz)):
two words you keep apart are learned as one item, in a fixed order. There is
no rule that says which verb of 開く/開ける is which, so learning them apart
mixes them up even when both are known; the pair in order is what you
remember, as he does on paper (the pair next to its meanings, one side
covered).

- **A pair** has a kind and two sides in order: `transitivity` (jidoushi,
  then tadoushi), `direction` (the giving side first: 貸す・借りる) or
  `confusable` (自転車・自動車). Each side holds its own word: spelling, kana,
  dictionary entry (or none, typed by hand) and a short meaning. So making
  a pair adds nothing to a list, and a pair needn't wait for its words to
  be learned: it's a good way to learn a verb (Mikita, 19 Dec). The same two
  words in the same order make a pair only once; the other way round is
  another pair.
- **Pair sets** are defined by you, as a class defines the pairs a test
  covers. A pair can be in several sets; deleting a set deletes the pairs
  that are in no other set. Mikita's own list of 53 pairs comes as "My pairs"
  (migration `0014_pairs`, `shared/pairSeed.ts`; each side's entry looked up
  in the pinned JMdict: 止める is two, とめる and やめる), each pair with a
  test sentence a side (migration `0018_my_pairs_sentences`,
  `shared/pairSentences.ts`); a side with a sentence of yours keeps it.
- **A set's page** (`#/pair-sets/1`) is a notepad: each pair in its order
  with its kana, its two meanings beside it, one under the other. "Hide
  meanings" or "Hide pairs" covers a side (the page's `SelfTest`, with its
  own labels), and a tap turns a pair over. With nothing hidden, a tap
  opens the pair's editor (`#/pairs/12?set=1`, Back and Save return to that set; a new one is
  `#/pair-sets/1/new`).
- **Test sentences**: each side can hold sentences as a school test gives
  them (the L1・L2 自他動詞 mini test: two columns, jidoushi left, five rows):
  the sentence with ＿＿ where the verb goes, an English hint for the form
  wanted ("decided") and the answer in that form (決めた). They're for test
  practice; while learning, a sentence a side shows filled in.
- **Test practice** (`shared/pairTest.ts`, PairTest, `#/pair-sets/1/test`,
  from the set's page): the school sheet (Mikita's L1・L2 自他動詞 mini
  test): up to five pairs of the set that have an order and a sentence a
  side, those missed last time first, a row each, jidoushi left and
  tadoushi right; each cell one of the side's sentences at random, a box
  where ＿＿ is and the hint under it. Enter goes to the next box; Check
  marks them all at once. The form asked counts in kana, romaji or as
  written (its kana from the word's: 決めた is きめた, as 決める is きめる;
  `answerKana`); the verb's dictionary form is shown as "right verb, wrong
  form", not counted. Each side's last answer is kept (`pair_practice`,
  migration `0017_pair_practice`), so a missed pair comes first in the next
  sheet; it sends no review grades, as kanji test practice doesn't.
- **Learning** (`shared/pairReview.ts`, PairGroup): a set's pairs that have
  an order (not confusable ones) in groups, cut as a lesson's kanji are in
  batches (3s, the last 2-4, in the set's order; `pairGroups`). A group
  (`#/pair-sets/1/groups/2`) is the notepad again, with each pair's hook and
  sentences, nothing linking away; then a check: each pair's meanings, under
  its sides' names, and a box a side to type the pair in its order (kana,
  romaji or the spelling; `checkPair`, `PairBoxes`). A miss shows the pair
  and what you typed, you type it once while looking at it, and it comes
  back two pairs on (at the end of the check, if fewer are left). When each pair has been right once, the group's pairs
  are introduced (`pairs.introduced_at`; "I know these" does it without a
  check). The set's page offers the next group, and Today's Learn new the
  next group of the first set that has one.
- **Review** (`worker/pairReview.ts`, PairReview, `#/pair-review`): each
  introduced pair has two FSRS cards (`pair_cards`), made when review first
  needs them and counted as reviewed by the check (dated when it was
  finished), so the gaps grow 1, 2, 4, 8 days as a word's (the side asked
  second starts a day or so later): `meaning` (the pair shown, recall its meanings,
  Show answer, grade) and `pair` (its meanings shown, type the pair in its
  order). One side a pair a day (`oneSideToday`: the one asked today, else
  the one due first, its meanings on a tie), as kanji keep writing apart; a
  pair introduced today starts tomorrow; up to 5 new pairs a day
  (`PAIR_NEW_PER_DAY`). A miss comes back in the session as practice, as in
  word and kanji review (`useReviewSession`).
- **A word's pairs** show on its editor and its dictionary entry
  (`WordPairs`, `GET /api/pairs/of-word`), matched by dictionary entry, or by
  spelling and kana when either side has none.

### Listening (`shared/listening.ts`, `shared/listeningDraft.ts`, `worker/listening.ts`, Listening, ListeningSession, ListeningToday, YouTubeSegment)

Mikita, 22 Dec 2026: listening is his weakest skill, and in the JLPT every
wrong answer is said in the talk too, while the right one often has to be
worked out (明日, the day after 火曜日: 水曜日, which nobody says). So it's
practised as the exam asks it: once, then a look at what was said.

- **A test** is one practice video on YouTube (The Nihongo Nook's N5 and N4
  playlists to start), with its questions: part (問題1-4), number, where it
  starts and ends in the video, how many answers (4 in parts 1-2, 3 in 3-4),
  the right one when known, and what was said. Tests come in as a JSON file
  (one test, a list, or `{ tests }`; `parseListeningFile` says what's wrong
  in a broken one) on the Listening tab; the same video again updates its
  test and keeps your answers. No transcripts are in the repository: it's
  public.
- **Drafting a file** (`npm run listening:draft`, `draftQuestions`): from the
  video's automatic Japanese captions (yt-dlp, on the Mac). A question runs
  from its number, said right after a bell, to a moment after the last line
  said before the next question or part (a second after its last word
  starts, when the captions time words): through the bells inside it, as
  N4 rings one between the question, the talk and the question asked
  again, so it stops once the question is asked again, before the video
  shows the answer (Mikita, 24 Dec: it stopped before the question came
  again). Sounds ([音楽]) are passed over, and only the lines YouTube
  repeats from the cue before are dropped, so a bell rung again soon
  still counts. Some videos' captions have no bell at all (N4 tests 2
  and 3): there a pause of 6 s after the last line said (sounds don't
  count), or "では始めます", stands for one, and after it a "番" or the
  next number alone is the next question, its other half not heard (a
  number before a count, "6" "人", isn't). "1番いいものは" (the practice's
  answer), 番目, 番線, 番組, 番号 and 番地 are no question's number there,
  and an answer's number after a pause is kept. A number counts only when it's the next one of its part,
  so spoken answers (1, 2, 3) aren't taken for one (the one after next counts
  too, so one missed number doesn't lose the rest of the part; the script
  names the missing ones). In parts 3-4 each answer gets its line, and a
  number the recognizer glued to it, when that number is a caption line of
  its own ("18", "時に来ます" is "1. 8時に来ます"), is split off. The answers are left out (only the video shows
  them); times and text want a check by ear.
- **A day** is three questions (`LISTENING_PER_DAY`): the next not yet
  answered, of one level, in the order tests were added and each test's
  order. The level is the one chosen on the Listening tab ("All" for every
  level), else ("Auto") the hardest with questions left when the day
  began, so a day keeps one level, as that's the exam ahead (Mikita, 29
  Dec: N5 came first though he had an N4 test; setting `listening_level`).
  A chosen level that's done says so, pointing to the tab. Then "3 more"
  if you like (three beyond the day's each time). One you answered
  but left before telling its right answer comes first next time, to tell it. Today shows them behind one button once a test is
  added, and the days in a row with the day's three done
  (`listeningStreak`; a study day starts at 4 am, as review's; today counts
  once it's done, so the streak isn't lost in the morning).
- **A question** (`#/listening/go`): the video, without its controls, plays
  from start to end once (`useYouTubeSegment` stops it there, or where the
  video ends); the answers appear only then. Your first answer is the one kept
  (`listening_answers`), as in the exam. Then the right one, or, when the
  file doesn't know it, "Which answer does the video show?" (the pause after
  the question, played on "Show it in the video" up to the next question's
  bell, 3 s before its number, 20 s at most: Mikita, 29 Dec, it played on
  into the next question), which saves it for the
  question, once. "The video shows another answer" puts right one the file
  got wrong. An answer you gave is kept over a newer file's
  (`answer_told`; the migration marks every answer known before it, as
  the files had none); a file's answer changes with a newer file; either
  is dropped and asked again when it no longer fits a newer file's number
  of answers. Then, when
  the file has notes (step 2, `ListeningNotes`): what decides it, the
  sentence with why in English and "Hear it again" (normal or slower) when
  it has times, and why not the others, each trap with its kind
  (`TRAP_KINDS`) and, in parts 3-4, its answer's number (each wrong answer
  once). Notes drafted for another answer than the one you put right are
  left out (a trap would name it). Claude drafts the notes and, in parts
  3-4 where the answers are said aloud, the answers, and a second agent
  checks them (Mikita, 29 Dec). "What catches you" on the Listening tab
  (`listeningStats`): your first answers whose right answer is known, by
  part, and the trap each wrong one fell into (`trapOf`: in parts 3-4 the
  picked answer's trap; in 1-2 the question's first, so a file lists a
  part 1-2 question's main trap first; none when a part 3-4 trap names the
  right answer. A part 1-2 answer put right from the video still counts
  its first trap, as nothing there says which answer the notes were
  written for), most often first, the numbers saying more after about
  `STATS_FROM` answers. "Practise" opens a round (#/listening/go?trap=…)
  of `LISTENING_PER_DAY` questions not yet answered that can catch you
  with the trap that catches you most (counted the same way), at any
  level. Its answers count for the day and the streak as any do.
  What was said; Listen again and Slower
  (0.75×). Then the question's words (`words` in the file: dictionary
  form and reading, drafted and checked the same way), the ones you have
  greyed with a list they're in, Listening first (`haveWord`: the same
  reading and spelling, as Shiori tells words apart; one you learn in kana
  only shows as yours once its entry is open). A word opens in the
  dictionary sheet over the question, to add as any word, to the
  Listening list (`LISTENING_LIST`, made the first time a word you don't
  have is shown, its name matched without case; Mikita, 29 Dec) unless
  you choose another. A phone can
  want a tap on the video before the first play: it says so when nothing
  starts, and a tap on the video plays the question. An iPhone can ignore
  the jump to the question before the video has played and start at 0:00,
  so the player watches the clock: well outside the question, it's put
  back at its start (Mikita, 24 Dec: it played on into the next question).
  A pause by a tap waits; the video's own end ends it. Once heard, a tap on
  the video just plays on, towards the answer it shows. "Too early / Too
  late" moves the question's end by 2 s and keeps it (adding the test's
  file again puts back the file's end); too early, before you pick, plays
  the rest at once.

- **The exam** (`#/listening/exam`, `ListeningExamCard`, `ListeningExam`;
  migration 0024; Mikita, 22 Dec: a whole section timed, every two weeks
  or so). Every `EXAM_EVERY_DAYS` (14) days after the last one finished, a
  whole test you haven't heard, as in the JLPT: each question plays once,
  then `EXAM_ANSWER_TIME` seconds to pick (12 in parts 1-2, 8 in 3-4);
  when the time runs out it counts as no answer and the next question
  plays by itself (the first waits for a tap: a phone plays only after
  one). The test is the newest of the day's level with no answer and no
  exam (chosen 30 Dec, for Mikita to change if he likes: a test you
  haven't heard, so the score says how ready you are), and the day's
  questions, trap rounds too, leave it aside while they have others (they
  go oldest first), and an exam's test while it goes on. One exam at a
  time (a unique index); leaving keeps its place, and the question you
  were on plays again. "End the exam here" ends it where it is, when the
  video won't play: the questions not reached stay unheard. A pick is also
  the question's first answer (`listening_answers`), so it counts for the
  day, the streak and "What catches you"; no answer in time keeps none,
  even with a pick sent after it, and going through the answers asks for
  it then. It's due all of the study day that holds the moment 14 days
  after the last one finished. At the end, the score by part (right of those whose
  answer the file knows, the rest to tell), then the answers gone through
  one by one as the day's are (`QuestionCard`), telling those the file
  lacks. The card on the Listening tab says when the next is due (it can
  be taken early), and lists the exams taken with their scores; Today's
  listening card says when one is due or going on.

### Reading (`shared/reading.ts`, `shared/fileWords.ts`, `worker/reading.ts`, Reading, ReadingChapter, FileWords, AddFromFile)

Mikita, 29 Dec 2026: he reads manga (Kimetsu no Yaiba) and books on paper
and wants help prepared ahead, as listening is, with no paid service at
first. So Shiori doesn't show the page: it sits beside your own copy as the
chapter's companion.

- **A chapter** comes in as a JSON file (one chapter, a list, or
  `{ chapters }`; `parseReadingFile` says what's wrong in a broken one) on
  the Reading tab: `kind` (`manga` or `book`), the work, volume (or null),
  chapter number and title, and its pages in order, each with the book's
  page number (`label`) and its bubbles (speech and captions) in reading
  order. A bubble has its `text` with the book's readings in brackets after
  the kanji they read (鬼[おに]に立[た]ち向[む]かう, as test sentences do),
  a `translation` in English, its `words` (dictionary form, reading and a
  short meaning here, `checkWords` as listening's) and its `grammar`
  (pattern, JLPT level or null for a point the lists don't have, a note in
  English, and its `point` on the grammar map where the pattern alone
  doesn't find it). A file for the same work, volume and chapter again replaces its
  pages and keeps the page you're on, and its being read. No book
  text is in the repository (it's public), and no pictures of pages are kept.
- **Preparing a file**: photos of the pages from the phone; Claude reads
  them in the project (no API: a trial on 29 Dec read about 30 bubbles
  right, where mokuro's free OCR got 4 wrong and added noise), drafts the
  words, grammar and translations, and a second agent checks the Japanese
  against the photos (Mikita, 23 Dec: drafted Japanese is checked by another
  agent).
- **Grammar levels** come from the common JLPT lists (no official list
  since 2010, so a level can be one off between lists). N5 and N4 show
  (`NOW_LEVELS`); N3 and up fold under "For later" (`forLater`), so a
  bubble doesn't pull you past your level.
- **Reading** (`#/reading/3?page=2`): a page at a time, its bubbles as
  cards: the text with furigana over kanji you don't know yet (Furigana
  below), its words (the ones you have greyed, `withYours` in
  `worker/fileWords.ts`, shared with listening; a tap opens the dictionary
  sheet, to add one to Manga or Books by the chapter's kind, unless you
  choose another), its grammar, and "Show translation", to open once you've
  tried. Previous and Next; the address follows the page and Shiori keeps
  it (`at_page`), so the tab goes on from it. "Chapter done" on the last
  page marks the chapter read.

### Easy news (`shared/news.ts`, `worker/news.ts`, News)

Mikita, 2 Jan 2027: NHK's easy news now and then (about once a week, or no
time limit at all), never a daily task, since the load is big enough.
NHK's site (NHKやさしいことばニュース, part of NHK ONE) has no public feed and
forbids copying its text, so Shiori keeps no story and fetches nothing: an
"Easy news" card on the Reading tab opens the site, "I read one" saves the
date (no streak or goal), and "Add words from a story" opens Add many
words for a News list, made the first time (archived, Add many words
offers your last list). Today shows one line, "A news story this week?",
from the start and whenever 7 days pass without a story or a "Not now";
it stays until you answer it, and a box on the card turns it off. The
state is the `news` settings row.

### Grammar map (`shared/grammar.ts`, `shared/grammarMap.ts`, `worker/grammar.ts`, Grammar)

Mikita, 1 Jan 2027: grammar learned in pieces, a year apart, never set
against each other. The map puts each point beside the ones that do the
same job.

- **Two layers.** Building blocks (`layer: 'blocks'`): verb forms (groups,
  dictionary, ます and stem, て, た, ない, ないで and なくて, ば, volitional,
  potential, passive, causative, causative-passive, command), い- and
  な-adjective forms, noun forms (だ and its forms are the な-adjective's; ある and いる, こそあど), plain and
  polite (and plain form + noun), particles. Then families by what you want
  to say (`layer: 'meaning'`): time, reasons, purpose, if and when, must and
  may, asking, wanting, change, state, giving, seeming, comparing, advice,
  verb add-ons, but, listing, clauses, honorific and humble. Mikita chose
  meaning over a tree by form; the form is on every point.
- **A point** (`GrammarPoint`): pattern, level (N5 or N4, from the common
  lists, which differ), meaning, a `gist` (the line its family shows beside
  the others), `forms` (what it attaches to, how, an example, and the
  `block` it is built on), examples with readings in brackets (shown with
  furigana over kanji you don't know), `compare` (what not to mix it up
  with, shown on both points), `also` (other families that list it) and
  `keys` (other spellings, as reading notes write them). A block lists the
  points built on it ("Used in"). The content is data in the code, drafted
  by Claude and checked by a second agent; a test keeps every link and
  reading whole.
- **Your state**: Not yet (no row), At school or I know it, in
  `grammar_states`. Families and the Study card count what you know (and,
  in the bar, what you met at school).
- **Finding a point**: the map's own search and the dictionary's (a Grammar
  card above the words) take a pattern (ために, てから, in katakana or
  romaji: kara) or English words in a point's name, keys, meaning or gist
  (because, passive). A reading note is linked by the `point` its chapter
  file names (kept if the map loses it: then by pattern), else by its
  pattern (`pointForPattern`). A note in brackets is part of the pattern
  there, so で (because) and で are two points; a bare pattern both layers
  share (と, て) is the meaning family's. It opens in the dictionary's
  sheet over the page you're reading; its links stay in the sheet, and a
  family's Back goes back in it (the map itself would leave the page).
- **Ids are kept**: your state and chapter files keep a point's id, so an
  id is never renamed.

### Pages (`shared/pageSession.ts`, PageView, PageGrid)

- A new page takes 10, 12 or 15 words (`PAGE_SIZES`), all from one list
  (fewer if that list has fewer waiting). The size is a per-device setting
  and defaults to 12. A page you shape can hold fewer, and adding words
  stops at the page size on this device (`MAX_PAGE_WORDS`, 20, on the
  server; a page doesn't store its size).
- The grid always has 3 columns and looks the same on phone and laptop.
- Stage `ordered`: every word in grid order, Japanese→meaning, then
  meaning→Japanese.
- Stage `shuffled`: the same steps mixed together, with only grid positions
  shown. A word's two directions never come one right after the other
  (`spreadWords`; Mikita, 27 Oct), except on a one-word page. Fillers near
  the end are put in the same kind of order.
- **A miss** (Missed, Don't know yet, or a wrong typed answer) shows the
  word in its spot on the grid, even in step 2, and you type its kana once
  while you look before going on: effort at the moment it isn't sticking.
  The miss counts as soon as you make it, so Stop before typing keeps it.
- **The retry comes after a real gap**: at least `MISS_GAP` (5) other cards.
  Near the end of a drill, steps already answered fill the gap ("fillers":
  asked again, not counted in the progress, and a missed filler doesn't
  count against its card). Fillers come only from other words, so on a page
  of three words or fewer the gap can be shorter; the screen says how many
  cards it is. A retry you get right finishes the step, but the miss stays
  recorded.
- **Misses are kept** per word and direction for each step
  (`page_words.ordered_misses_*`, `shuffled_misses_*`). Step 2 has no cue,
  so its misses set how each card starts review (`graduationGrade`): right
  first time counts as Good, one miss as Hard, more as Again. Step 1 misses
  are only recorded. A learned page lists its step 2 misses.
- The first real review is always the start of the next day (`graduate`),
  whatever the grade.
- A drill in progress is kept on the device (localStorage, once something
  is answered), so Stop and Start carries on with the same misses
  ("Continue step 1"). Changing the page's words or deleting the page drops
  it, and the next Start is fresh.

### Practice that doesn't count (PageView, Practice, `shared/wordParts.ts`)

Mikita, 27 to 30 Oct: a word learned on a page was often gone the next
evening, and the only ways back were counted. These add effort without
touching misses, grades or the schedule.

- **Test yourself on a page** (any stage; meant for the first view, before
  step 1): "Hide meanings" or "Hide Japanese" covers that side of every
  card, and tapping a card turns it over (tap again to cover it). Hiding
  the Japanese hides its sound too. Nothing is sent or kept. "Study the
  page again" in a drill or in practice opens the same view (`StudyPage`,
  shared with the page; Mikita, 3 Nov), so going back to the page can be
  testing yourself again rather than reading it.
- **Practise** (`#/practise`, the Words screen's Practise card, and on Study): tick one or more
  learned pages; `#/practise/3,5` drills their words as the shuffled step
  does (both directions, a word's two directions apart, misses typed once
  and back after `MISS_GAP` cards), but the page is hidden until "Where is
  it on the page?" shows it (a miss shows the word in its spot while you
  type it). A learned page has "Practise this page"; a link with pages
  that aren't learned (or are gone) leaves them out. It sends no grades,
  no misses and no change to when words come back; the only thing sent is
  a furigana peek's kanji hint, which moves a kanji to Still learning as
  everywhere. Leeches are left out, as in review, and named with a link to
  their list (Mikita, 23 Nov). Practice belongs after review, since
  practising first makes review grade minutes-old recall and FSRS then
  brings words back too late (15 Nov): while reviews are due, Practise and
  a learned page show a "Review first" nudge (never a block), and the end
  of a review with misses, and Practise, offer **Practise today's misses**
  (`#/practise/missed`: words graded Again in review since the study day
  began, still in review, on their learned pages). Practise also offers the
  words **missed this month** (`#/practise/lately`, `missedLately`: Again
  in review in the last 30 days, or more wrong than right in kanji test
  practice and answered there in that time; the 30 most missed at most,
  shuffled).
- **Memory hooks where a word is hard**: tap a word on a page (with nothing
  covered) to write its hook, and a missed review card offers "Write a
  memory hook" while you type it once (a hook not saved yet is saved when
  the typing is done). A leech's new hook lets it back into review, and
  the editor says so. Mikita's words that stuck all had a
  sound-alike story (ほる and a HOLE); the ones that faded had none, or were
  long compounds.
- **Word parts** (`wordParts`, `GET /api/dict/parts`): the hook editor
  shows a compound split into dictionary words, the longest first from the
  left (夜明け: 夜 "night" + 明け "dawn"). A verb ending the word is read in
  its dictionary form: an ichidan stem with its okurigana plus る (入れず as
  入れる) or a godan negative (利かず as 利く), never a bare kanji plus る
  (目覚まし isn't 覚る); other spellings of the word itself
  aren't parts (夜明 of 夜明け); pieces that aren't words (を) stay as plain
  text. Parts show only when at least two of them are words. Kanji
  meanings need KANJIDIC2 (v0.3).

### Pages you shape (PagePicker, PageView, `shared/similar.ts`)

- **Pick the words** (`#/pages/new`, or `#/pages/new/<list>`): the list's
  search box and filters, over its waiting words and then its words still to
  check (picking one says you don't know it yet, the same as "I didn't know").
  Up to the page size, from one list, in the order you pick them.
- **Change words** on a page still in step 1: swap a word for the list's next
  waiting word or one you pick (it takes the same spot), take it off without
  a replacement (the others close up), or add one at the end. The word taken
  off goes back to waiting, or is set aside. Step 2 has drilled the page, so
  its words stay.
- **Close in meaning**: words whose core meanings share a meaning word
  (fillers like "to", "be", "something" don't count) are pointed out while
  you pick and on a page in step 1, since they compete for the same spot in
  memory.
- **Delete a page**: an unfinished page's words go back to waiting. A learned
  page's words keep their cards and review history; only the page goes, so
  review can't show it any more. Page numbers aren't reused, except that the
  newest page's number comes back if it's deleted.
- Every change is one D1 batch guarded on what was checked. A word put on
  the page that changed meanwhile (set aside or put on another page on the
  other device) fails the batch. A swap puts the new word in the old one's
  spot wherever it is now, an add goes at the end of the page as it is now,
  and a word already taken off (or moved) on the other device changes
  nothing ("reload and try again").

### Review (`shared/scheduler.ts`, `shared/queue.ts`)

- FSRS via ts-fsrs with desired retention 0.9. Short-term steps are off,
  because same-day practice happens on pages and in relearning (below). Fuzz is on.
- **Young words** (`capYoung`): for a card's first `YOUNG_REVIEWS` (4)
  reviews, graduation included, Good gives at most double the last gap
  and Hard at most the same gap, so a new word comes back after 1, 2, 4
  and 8 days before FSRS takes over (Mikita, 30 Oct: words known on the
  page were gone the next evening, and the next gap was already days).
  Again and Easy are FSRS's own; Easy is the way out for a word you
  already know. The last gap is the one planned, or the whole days
  you actually left if more, so a late review grows from what you left and
  the time of day you review doesn't round 2 days to 1 or 3. Words marked
  known at check skip this: their first gap is FSRS's own. The grade line shows the
  capped gaps. FSRS still updates stability from each answer.
- **Relearning the same day**: Again (a wrong answer, Don't know, or the
  Again button) is graded as usual, then you type the kana once while
  looking at the word, and the card comes back in the same session after
  `MISS_GAP` (5) other cards (sooner if fewer are left), marked "Again
  today: practice, not graded". It comes back until it's right once:
  "Missed" (or a wrong typed answer) means type it once more and go round
  again; "Got it" ends it. Retries send nothing, so the schedule only sees
  the first answer, and a leech skips them (it has left review). They live
  in the page's memory only: leaving review drops them.
- Each word has two cards: `jp_en` (recognise) and `en_jp` (produce, answered
  by typing kana; on a laptop, romaji is turned into kana with WanaKana).
- Only one card per word per day, so answering one direction never gives away
  the other. Due cards come first, most overdue first, then up to
  `TYPING_CARDS_PER_DAY` (10) new cards, shared between lists by weight (see
  Lists). Page words graduate straight into review, so the only new cards are
  the meaning→Japanese cards of words you knew in the check pass.
- **Leeches**: an Again that brings a card to `LEECH_LAPSES` (4) lapses
  since the word was last let into review, or since its last three right
  answers in a row (below), makes the word a leech
  (`words.leech_at`). It leaves review, since another look isn't working;
  review says so, Home lists leeches by list, and each list has a "Leeches
  only" filter (`#/lists/<id>/leeches`). From the word's editor:
  - **Relearn on your next page** (`relearn`): the word waits again, first in
    each of its lists, and leaves its old page. When the new page graduates its two
    cards start afresh (same card ids, so the review history stays). Its spot
    on the old page stays as an empty cell in the grid, as does a deleted
    word's, so the other words keep the place you learned them in (Mikita,
    22 Dec). Pages don't store their size, so a spot after the last word left
    isn't drawn; no word moves either way.
  - **Show it a new way**: saving a changed spelling or meaning, or a new
    memory hook, lets it back into review (`updateWord`). Saving it
    unchanged doesn't: another look the same way is what isn't working.
  - A **memory hook** (`words.hook`, any word, up to `MAX_HOOK` (300)
    characters): your own way to remember it, shown with the answer in
    review and the drill.
  - **Set it aside**, as for any word. A set-aside word is no leech;
    bringing it back puts it in review.
  Whenever a word is let back in, each card's `lapse_base` becomes its
  lapse count, so each card takes `LEECH_LAPSES` more lapses of its own to
  make the word a leech again. Three right answers in a row on a card
  (`LEECH_RESET_STREAK`: Hard, Good or Easy, without a page peek) count its
  lapses afresh the same way, read from its latest `review_log` rows
  (index `review_log_card`): a word you keep getting is rooted, so old
  misses shouldn't add up to a leech (Mikita, 27 Dec, asked for a reset
  after a few right answers; three is Claude's pick). The lapse count shown
  on a word stays the total. Words in review that already had that many
  lapses became leeches with migration `0006_leeches` (at once, not when
  next due); loading an older backup does the same.
- **New words a day** (`shared/study.ts`, Settings › New words): the words you
  start on pages, default 12, 1–50. Stored on the server (`settings` key
  `study`), so every device shares it. The count is the words on pages
  started this study day, as they are now: deleting such a page, or taking
  a word off it, gives the room back, since those words wait again. Once today's count reaches the number, Pages asks ("Start
  another page anyway") instead of blocking, since study days are irregular.
- **Grade intervals**: each review card comes with the interval each grade
  would give (`intervals`, FSRS without the jitter), shown as "~7d" in a
  quiet line under each button. Settings › How grading works turns the line
  off (`study.showIntervals`, shared by devices; Mikita, 27 Oct: once you
  know what the grades do, it needn't show every time). Grading adds the jitter, so the real date can differ: by about two
  days at a week, a week at three months, three weeks at a year. "How
  grading works" opens Settings › How grading works, a short copy of
  "Buttons and what they do" below; change both together.
- A peek at the word's page caps the grade at Hard.
- A grade carries the card's due date as it was shown; if the card has
  moved on since, the server changes nothing. Its writes also hold only
  while the card's due date is the one it read, so two tries racing each
  other grade once. Either way the answer is the card as it is now, leech
  included. The check pass gets the same from its status guard, inside the
  batch too, so a late "didn't know" can't leave an inbox word with cards.
  A 409 counts on screen only when it answers the same answer sent again
  after a lost save; any other 409 moves on without counting.
- The core meaning can be edited from the answer. `senses` keeps the full
  dictionary list.
- Optional listening practice: Japanese→meaning cards are heard before they're
  shown.

### Furigana (`shared/furigana.ts`, `src/furigana.ts`)

- Known kanji are the N5+N4 lists (or N5 only, or none), plus "Also known",
  minus "Still learning". The lists are the common unofficial JLPT ones.
- Furigana are shown only over kanji that you don't know. A word linked to
  the dictionary has its reading per kanji from JmdictFurigana (冬眠 → 冬(とう)
  眠(みん), so only 眠 gets furigana when you know 冬). Otherwise the reading is
  lined up with the written form around okurigana (食べ物 → 食(た) べ 物(もの)),
  and furigana go over a run of kanji with an unknown one; if the reading
  can't be lined up, it goes over the whole word.
- On a question, "Show furigana" (shortcut F) reveals the hidden readings. Each
  peek is logged against those kanji in `kanji_hints`, not against the word's
  grade. After `HINTS_TO_LEARNING` (2) peeks, a kanji moves to Still learning.
  Taking it off that list clears its count; the rows are kept as history for
  future kanji cards.
- Furigana settings are stored on the server, so the phone and the laptop
  agree. Audio and page size stay per device, in localStorage. All of them
  are on the Settings screen, which says which kind each one is.
- Free text you write, such as a pair's test sentences, has no dictionary
  reading, so you give one in brackets after the kanji it reads:
  授業[じゅぎょう]が＿＿。 (full-width ［］ too). The brackets read the run of
  kanji right before them, so 行き先 is 行[い]き先[さき]. The same rule
  decides whether it shows (`rubyText`, RubyText), and a reading's brackets
  never show. Only kana count as a reading: other brackets ([N5]) stay as
  written.

## Buttons and what they do

A guide for the learner. **Review** decides when you see a word again. The
check pass decides where a word goes, and the page drill decides how its
cards start: misses in step 2 make a card come back sooner.

### Check pass (imported words)

Say the meaning to yourself first, then tap **Show answer**.

| Button | Use it when | What happens |
|---|---|---|
| I knew it | The meaning came right away, without guessing | The word goes to review. Japanese → meaning counts as one Good review. Meaning → Japanese becomes a new card, because you haven't produced the word yet. |
| I didn't know | Anything less than that | The word goes to the inbox and waits for a page |
| Not worth learning — remove it | You don't want this word | The word is set aside and never shown again |

If you aren't sure, choose "I didn't know". A page costs a few minutes. A
falsely "known" word fails in review, and that does more harm.

### Page drill

| Button | What happens |
|---|---|
| Show answer (Space) | Reveals the meaning or reading |
| Don't know yet (1) | Shows the answer and counts the step as missed |
| Missed (1) / Got it (2) | Missed shows the word in its spot; type it once to go on, and it comes back after `MISS_GAP` (5) other cards, never right next to the word's other direction. Got it removes it. |
| Study the page again | Counts the current step as missed and goes back to the full page; the drill continues afterwards |

When both steps are done, the page graduates. Each card counts as one review
graded by step 2: Good if you got it right first time, Hard after one miss,
Again after more. The first real review comes the next day either way, but a
Hard or Again card comes back sooner after that.

### Review

Answer first:

- **Japanese → meaning:** say the meaning, then tap **Show answer**.
- **Meaning → Japanese:** type the kana. The app checks it.

Then grade how the recall felt. Under each button, a line says roughly when the
word comes back if you press it (for example "~7d" under Good), until you turn
it off in Settings:

| Grade | Choose it when | Effect on the card |
|---|---|---|
| **Again** (1) | You didn't recall it, or you recalled it wrongly | Counts as a lapse (four make a leech, which leaves review for a new approach; three right answers in a row start the count afresh). Stability drops sharply, so the word comes back soon (a day for a new word, a few days for a well-known one), and difficulty rises a lot. |
| **Hard** (2) | You recalled it, but slowly, with effort, or unsure | A pass. The interval is shorter than Good, and difficulty rises a little. |
| **Good** (3) | You recalled it normally | The normal choice for a correct answer. The interval grows, and difficulty eases slightly. |
| **Easy** (4) | Instant and effortless, and you'd be fine seeing it much later | A pass with a much longer interval. Difficulty drops a lot. |

The app limits some choices:

- **Don't know (1):** shows the answer and counts as Again. The only
  button left is **Continue**, with "Counted as Again" (and when it comes
  back) under it, so it doesn't read as "try again now" (Mikita, 28 Oct). A
  quiet line under Don't know / Show answer says the difference. After
  an Again you type the word once, and it comes back later in the same
  session as practice until you get it right once (unless that Again made
  it a leech: it leaves review instead).
- **Wrong typed answer:** the same, Continue counted as Again. The arrow
  beside Continue opens a menu of rarer ways to count it, as GitHub's merge
  button does, so they make no noise under it (`SplitButton`; Mikita,
  28 Dec). It's a disclosure (`aria-expanded`), not an ARIA menu, and a
  focused button takes Enter and Space itself, before the review keys. "It was a typo — count it as correct" unlocks the other grades.
  "Almost — Again, but not towards a leech" is for a near miss that isn't
  a typo (aseba for esaba: the word is there, its sounds slipped): it is
  sent as Again (`almost`), so the word comes back soon and is typed once,
  but `lapse_base` moves past its lapse, so it doesn't count towards a
  leech (Mikita, 27 Dec). Word review only, as only words have leeches.
- **"Where did I learn this?" (page hint):** caps the grade at Hard.
- **"Show furigana" (F):** doesn't limit the grade. The peek counts against the kanji instead.

**Rules of thumb**

- **Good is the default for a correct answer.** Most correct answers should be
  Good.
- **Hard means correct but effortful.** It isn't a softer Again. If you didn't
  recall the word, press Again.
- **Use Easy rarely.** It pushes the word far away, and an Easy you didn't
  deserve costs a forgotten word later.
- **Be honest rather than kind.** Grading Good on a guess makes FSRS think you
  know the word, and the word disappears for weeks. Again only brings it back
  sooner.

**Example intervals.** These come from the current settings (retention 0.9,
default FSRS weights). The app adds a little random jitter, so real dates vary:
by a day or two at these early intervals, by weeks at a year.

| Situation | Again | Hard | Good | Easy |
|---|---|---|---|---|
| First review the day after a page, for a card that graduated Good | 1 day | 5 days | 7 days | 12 days |
| Well-known word, stability around 4 months | 4 days | ~9 months | ~12 months | ~20 months |

On a well-known word, Again costs a lot: about 4 months of stability drops to
about 4 days, and the higher difficulty slows its growth afterwards. That's
why an honest Again early on is cheaper than a lucky Good.

## Backup and restore (`shared/backup.ts`, `worker/backup.ts`)

- **The file.** One JSON file holds every row of every table (`lists`,
  `words`, `pages`, `page_words`, `cards`, `review_log`, `settings`,
  `kanji_hints`), read in one
  D1 batch so it's consistent. It records the format version and the latest
  migration it fits (`BACKUP_SCHEMA`); a unit test fails when a new migration
  or table isn't reflected there.
- **Download.** Settings › Backup › Download backup saves
  `shiori-backup-YYYY-MM-DD.json` from `GET /api/backup`. The app checks the
  file before saving it, so an error or a Cloudflare Access sign-in page is
  reported instead of being saved as a backup.
- **Nightly copy.** A cron trigger (03:30 UTC, `wrangler.jsonc`) saves the same
  file to the private R2 bucket `shiori-backups` as
  `nightly/shiori-backup-YYYY-MM-DD.json` and deletes copies older than
  `KEEP_DAYS` (30) days, so a missed night leaves a gap. Settings › Backup
  shows when the last one was saved, and turns red when it's more than a day
  and a half old, because that means the nightly runs are failing (see the
  Worker logs). Home then shows a red warning too, so it isn't missed. Until
  the first copy exists it can't tell a failing run from one that hasn't
  happened yet, so check Settings the morning after a deploy that touches this.
  The bucket must exist before a deploy:
  `npx wrangler r2 bucket create shiori-backups`.
- **Time Travel.** D1 also keeps its own point-in-time history (7 days on the
  free plan, 30 on paid), which is the quickest undo while the database exists.
  The files are for everything else: a deleted database, a lost account, or
  keeping a copy off Cloudflare.

**Restoring from a file**

1. Get a file: download one, or fetch a nightly copy with
   `npx wrangler r2 object get shiori-backups/nightly/shiori-backup-2026-10-25.json --remote --file backup.json`.
2. Turn it into SQL: `npm run backup:sql -- backup.json --replace > restore.sql`.
   `--replace` deletes the rows already in the database first; leave it out
   for an empty one.
3. If the database is gone, create it again (`npx wrangler d1 create shiori`,
   put the new id in `wrangler.jsonc`) and apply the migrations
   (`npx wrangler d1 migrations apply shiori --remote`).
4. Load it: `npx wrangler d1 execute shiori --remote --file restore.sql`.

The script checks the backup's schema against `migrations/`: it refuses a
backup from code newer than the checkout, and notes an older one. An older
backup still loads: each INSERT names its columns, so new columns take their
defaults, and a table added after the backup (`TABLE_SINCE`) starts empty.
A backup from before lists gets them the way the lists migration made them
(`LISTS_FROM_LABELS`): the starting lists plus one per import label, each word
on its label's list and each page on its words' list. A current backup
replaces the starting lists with its own.
If a `--replace` load fails partway, fix the cause and run the same file
again (its deletes come first), or rewind with Time Travel.

## Screens: shared shapes

Every kind of review looks and behaves the same (Mikita, 17 Dec: word and
kanji review had their buttons in different places and styles), so pairs
can join later without a third copy.

- **One review engine** (`src/components/ReviewSession.tsx`):
  `useReviewSession` loads a queue, moves through it and puts a missed item
  back a few items on as practice (`retryAt`); `useSaveGrade` sends a grade,
  keeps the answer on screen when the save is lost and ends the session when
  it's turned down; `useReviewKeys` gives every review the same keys (Space
  shows, 1 is Don't know or Again, 2–4 Hard, Good, Easy, 2 is Got it on a
  retry, and 1 is Missed only where Missed shows; before a typed card's
  answer, its box takes the keys). The card is followed, outside it, by the same controls:
  `RevealButtons` (Don't know beside Show answer, or Don't know alone under a
  typed answer's box) and `ReviewGrades` (Again to Easy, Continue after a
  wrong answer with a menu beside it for a typo (and Almost in word review),
  Got it or Missed on a retry, Saving…). Word
  review (Review) and kanji review (KanjiReview) use them all; the page
  drill uses `RevealButtons` and keeps its own Missed / Got it, as nothing
  it answers is a grade.
- **Tabs** (Mikita, 17 Dec: words, kanji and verb pairs are equal kinds of
  practice; 1 Jan: six tabs were too many, and he mostly uses Today): the
  bottom bar is Today · Study · Listening · Reading. Study (`#/study`) is a
  card per kind you learn, Words, Kanji and Pairs (and later Grammar), with
  its next thing to learn (`components/LearnNext.tsx`, the same rows as
  Today's Learn new) and a heading that opens its screens: Words has pages,
  practice and lists; Kanji (`#/kanji-courses`) each course with its next
  batch (the first batch, in course order, with a kanji not introduced:
  `nextInCourse`), and test practice; Pairs its sets. Those screens start
  with "‹ Study" and keep Study marked in the bar. The dictionary and
  Settings are icons at the top right. A tab can shrink below its label,
  which is then cut short rather than spilled past the bar's edge
  (e2e/tabbar.spec.ts).
- **Today** (`#/`) is the day: one daily review of every kind with some
  due, words first, then kanji, then pairs (`#/review?then=kanji,pairs`;
  each review ends on the next kind still to come with some due:
  `DailyNext` in `components/dailyReview.tsx`), with Only words / Only
  kanji / Only pairs when more than one kind is due; today's listening once a test is added; Learn new, a row per kind with the next thing to learn; then the
  test coming up, leeches and a stopped backup, and a line for easy news
  when a week has passed without a story (Easy news, below).
- **Back** is always a `BackLink` at the top left, "‹ where it goes" (a
  page: "‹ Words"; a kanji's page: "‹ Back", a step back in history).
- **Deletes** are a `DangerButton` (quiet red text, never full width, never
  a grade's red border) in a `DangerZone` below a line at the end of the
  screen: a page, a kanji lesson, a course. Deletes of a thing inside a
  screen stay with its other actions, in the same style: a word's in its
  editor, a test's after Save and Cancel, an empty list's beside Archive.
  An entry opened from a compound's part also has "Results for …" at the
  top right: not a back link, a jump past the trail of entries.

## Architecture

| Part | Where | Notes |
|---|---|---|
| UI | `src/` (React 19, Vite) | Screens: Home (Today), Study (the Study tab: cards for Words, Kanji and Pairs, rows shared with Today in `components/LearnNext.tsx`), Triage (Check), Pages (Words), PagePicker, PageView, Lists (with ListWords under it), Dictionary (search and entry page), KanjiCourses (Kanji), KanjiPage, Review, Settings (with Import under it). API calls (`call()` in `src/api.ts`) give up after `REQUEST_TIMEOUT_MS` (15 s; an import gets 2 minutes, the backup download has no limit). Answers show "Saving…" after half a second; if a save is lost on the way the answer stays on screen to send again (`SaveStatus`), while one the server turns down (a 4xx) shows its error as before |
| Shared logic | `shared/` | Pure TypeScript used by both UI and worker; unit tested |
| API | `worker/index.ts` (Hono on Cloudflare Workers) | Under `/api/*`; the rest is the single-page app. Also the nightly cron (`scheduled`) |
| Data access | `worker/`, a file per area: `words`, `wordDict`, `lists`, `pages`, `triage`, `review`, `cards`, `settings`, `kanji*`, `pairs`, `pairReview`; `db.ts` holds what they share | Multi-row changes run as one D1 batch, so a failed or repeated request can't leave half-done state |
| Database | D1 (SQLite), `migrations/` | `0001_init.sql`, `0002_furigana.sql`, `0003_lists.sql`, `0004_dictionary.sql`, `0005_drill_misses.sql`, `0006_leeches.sql`, `0007_kanji.sql` |
| Dictionary | D1 `shiori-dict`, `dict-migrations/` | JMdict with an FTS5 index, and KANJIDIC2 kanji; no study data (`worker/dict.ts`) |
| Backups | R2 bucket `shiori-backups` | Nightly JSON copies, 30 days (`worker/backup.ts`) |

### Data model

- `lists`: name, `weight`, `pages_per_week`, `paused`, `focus_until`,
  `archived_at`.
- `words`: kana, kanji, `senses` (JSON), `core_meaning`, pos, source,
  `source_list` (the import label), `list_id` (the list that paces it),
  `source_order`,
  `renshuu_mastery`, `status` (`unverified` → `inbox` → `on_page` →
  `graduated`, or `ignored`), and from the dictionary `dict_seq`,
  `dict_checked` (how many dictionary chunks were loaded when it was looked
  up), `furigana` and `usually_kana`. `source` is `renshuu` or `dictionary`.
- `words` also keeps `leech_at` and `hook`, and `cards` keeps `lapse_base` (Leeches above).
- `list_words` (migration `0011_list_words`): every list a word is in, with
  its `position` there (one counter across lists; relearning a word puts it
  first in each).
- `pages` and `page_words`: page number, stage, `list_id`, each word's
  fixed position, and its drill misses per step and direction (migration
  `0005_drill_misses`).
- `cards`: one per word and direction, with the full FSRS state as JSON plus
  `due` / `state` / `lapses` for queries.
- `review_log`: every review, triage and graduation, with the hint flag, typed
  answer and duration. This is enough to refit FSRS parameters later.
- `settings`: key-value pairs for settings that describe the learner
  (`furigana`, `study` for new words a day, `kanji_test`, and
  `listening_level` for the level of the day's listening, and `news` for
  when you last read an easy news story, the last "Not now" and whether
  Today reminds you).
- `kanji_hints`: one row per furigana peek, per kanji.
- `kanji`: kanji you've made your own: `literal`, your memory `hook` (Kanji
  above), `later` for a test kanji put off (Kanji test practice), and
  `introduced_at` once its batch is learned (migration
  `0010_kanji_introduced`, Kanji courses above).
- `kanji_cards` (migration `0012_kanji_cards`): one per introduced kanji
  and side (`writing`, `meaning`, `on`, `kun`), FSRS state as `cards` has;
  since `0015_kanji_reading_cards` a reading side is one card per
  reading (`reading`: the on reading or kun stem; '' for writing and
  meaning, and for the old on and kun cards, kept unasked), `carried_from`
  naming the old card a reading card went on from;
  `kanji_review_log` logs each grade (and its reading); `kanji_readings` holds readings
  switched on or off by hand (Kanji review above).
- `kanji_tests` (migration `0013_kanji_tests`): a course's tests: name,
  date, and the lessons covered as a JSON array of lesson ids.
- `kanji_practice`: per test question (`reading:12`, `meaning:構`), its
  misses and rights.
- `kanji_courses`, `kanji_lessons`, `kanji_lesson_kanji` and
  `kanji_lesson_words` (migration `0009_kanji_courses`): a course's name
  and word list, its lessons in order, each lesson's kanji in order, and
  the words linked to it (Kanji courses above).
- `pair_sets`, `pairs`, `pair_set_pairs` and `pair_sentences` (migration
  `0014_pairs`): your sets in order, each pair's kind and two sides
  (`first_*`, `second_*`: kanji, kana, dictionary entry, meaning) and hook,
  which sets hold it and where, and its test sentences per side (Pairs
  above). `pairs.introduced_at`, `pair_cards` (one per pair and side,
  `meaning` or `pair`) and `pair_review_log` (migration `0016_pair_cards`):
  pair review; `pair_practice` (migration `0017_pair_practice`): each
  side's last test practice answer (Pairs above).
- `listening_tests`, `listening_questions` and `listening_answers`
  (migration `0019_listening`): each test's video, level and title, its
  questions (part, number, `start_s`/`end_s`, options, answer, transcript;
  `notes` JSON and `answer_told`, migration `0021_listening_notes`;
  `words` JSON, migration `0022_listening_words`), and
  your first answer to each (Listening above).
- `listening_exams` and `listening_exam_answers` (migration
  `0024_listening_exams`): each exam's test (one exam a test), when it
  started and finished, and what you picked for each question (NULL: no
  answer in time).
- `reading_chapters`, `reading_pages` and `reading_bubbles` (migration
  `0023_reading`): each chapter's kind, work, volume, number, title, the
  page you're on (`at_page`) and `finished_at`; its pages' book page
  numbers; each bubble's text, translation, and `words` and `grammar` JSON
  (Reading above).
- `grammar_states` (migration `0025_grammar`): your state for a point of
  the grammar map by its id (`school` or `known`; no row is not yet).

## Development and testing

- `npm run dev -- --host` serves the app and the API on port 5173, with local
  D1 in `.wrangler/state`.
- `npm test` runs Vitest over `test/`: pure logic and the database layer
  against a local D1.
- `npm run test:e2e` runs Playwright at iPhone and laptop sizes, on port 5174
  with its own database (and R2 copies) in `.wrangler/e2e`. The test-only
  endpoints (`/api/test/reset`, `/api/test/make-due`, `/api/test/nightly`)
  are on only for that server. Its dictionary is the sample in
  `test/fixtures/dict_sample.json` (81 entries made with `dict:build
  --forms`, plus 明け added by hand for word parts: keep it if the sample
  is rebuilt). Never point the end-to-end tests at
  `.wrangler/state`: an early run wiped real study data that way.
- Commits end their subject line with an emoji that fits the change.
