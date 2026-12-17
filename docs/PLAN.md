# Shiori plan

Where the project stands and what comes next. Start here when picking the work
back up. For how the app works, see [DESIGN.md](DESIGN.md).

## Status (2026-12-17)

- **v0.1 is merged into `main`** (PR #1, squashed as 6dd130e; history on
  `main` was rewritten on 25 Oct so every commit is Mikita's with an emoji
  subject). It includes import, the check pass, pages, FSRS review, audio,
  furigana with peeks, and furigana settings synced across devices. New work
  starts from `main` on a new branch.
- **Not production yet.** Mikita imported his Renshuu words and tries the app
  casually, but doesn't rely on it.
- **Deployed on Cloudflare** (25 Oct) at `https://shiori.nikagra.workers.dev`,
  behind Cloudflare Access (all traffic, Mikita's Cloudflare account, 7-day
  sessions). Preview URLs are off (`preview_urls: false`). D1 database
  `shiori` holds the 450 manga words copied from the laptop. The iPhone uses it
  from the Home Screen; furigana settings sync between phone and laptop.
- **Deploy on merge**: `.github/workflows/ci.yml` tests every PR and deploys
  `main` after each merge, using the `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID` repository secrets. The first automatic deploy ran
  on 25 Oct (run 40244891019). Actions are pinned to commit SHAs (required in the repo
  settings) and Dependabot bumps them monthly.
- **The laptop is the development copy.** `npm run dev` uses its own database
  in `.wrangler/state`, separate from the cloud one. An old database holding
  only test data is kept in `.wrangler/state-test-backup-20261025` and can be
  deleted.
- Tests: unit tests, end-to-end runs at iPhone and laptop sizes, and
  `tsc -b` all pass (counts in each PR).
- **Backup and export** (26 Oct): Settings › Backup downloads all study data as
  one JSON file, a nightly cron saves the same file to the private R2 bucket
  `shiori-backups` (30 days kept), and `npm run backup:sql` turns a file back
  into SQL. A restore through local D1 was checked by hand. See "Backup and
  restore" in DESIGN.md. Mikita enabled R2 and created the bucket on 26 Oct.
- **Lists you manage** (26 Oct): a `lists` table (migration `0003_lists`)
  with the four starting lists; existing words and pages moved onto them.
  Lists (a new tab) adds, renames, merges, archives and deletes lists and sets
  each one's weight, weekly target, pause and focus. Every page comes from one
  list; "New page" asks which, or picks the one furthest behind its pace.
  Check has a list picker too (Mikita, 26 Oct: one big import blocked the
  others), and across lists it follows priority.
  Today's new review cards are shared by weight. Older backups still load
  and get their lists. See "Lists" in DESIGN.md. After pulling on the laptop,
  run `npm run db:migrate:local`; the deploy applies it to D1.
- **Settings** (26 Oct): a Settings tab replaces the Import tab and holds
  words per page, audio, furigana, links to Import (`#/settings/import`; old
  `#/import` links still work) and Lists, and Backup. Home keeps the tiles
  and the welcome note, plus a red warning when the nightly backup has
  stopped (it links to `#/settings/backup`). Pages shows the page size and
  links to Settings. No data or API changes.
- **Words you can see and change** (26 Oct): each list opens to its words
  (`#/lists/<id>`: the "See all N words" link on its card, or the word count
  of an archived list), with one search box for kana, romaji, kanji or
  meaning and filters by state (to check, waiting, on a page, learned, set
  aside). Tap a word to edit its kanji, kana and core
  meaning, move it to another list, set it aside (or bring it back), check it
  again, or delete it. A word on an unfinished page can only be edited. The
  search and filters (`shared/wordSearch.ts`, `WordFilter`) are ready for
  picking words into a page (step 3). No migration.
- **Pages you shape** (26 Oct): Pages › "Pick the words yourself" builds a
  page from words you pick in one list (waiting, or still to check), with the
  list's search box. On a page still in step 1, "Change words" swaps a word
  for the next waiting one or one you pick, takes it off or adds one; the
  word taken off goes back to waiting or is set aside. Words close in meaning
  are pointed out. Any page can be deleted: an unfinished page's words wait
  again, a learned page's words keep their reviews. No migration.
- **Dictionary** (27 Oct): English JMdict with per-kanji readings, in its
  own D1 database `shiori-dict` (created 27 Oct, id in `wrangler.jsonc`).
  "Add a word" (Home, or a list) searches it by kana, romaji, kanji or
  English and adds the word to a list, waiting for a page. Imported words
  are matched to entries (all 450 manga words match) without changing your
  meanings; a word with no match is flagged in the check pass, and a
  word's editor shows the dictionary's meanings and can pick another
  entry. Furigana go over each unknown kanji (冬眠: only 眠). Settings ›
  Dictionary shows what's loaded and the credits. Migration
  `0004_dictionary`. The **Dictionary** GitHub workflow fills the cloud
  dictionary over six nights (common words on the first); on the
  laptop, `npm run dict:download && npm run dict:build && npm run
  dict:load` loads all of it in a few minutes. See "Dictionary" in
  DESIGN.md.
- **Finish review, part 1** (27 Oct): a line under the grade buttons shows
  roughly when the word comes back ("~7d"), with a "How grading works" guide
  in Settings that can also turn the line off. The daily limit moved to where new words come from: Settings ›
  New words sets **new words a day** on pages (default 12, shared by
  devices), and Pages asks before starting more. The check pass's typing
  cards keep their own fixed 10 a day (was 20). No migration. The plan for
  the rest of step 5 is in the
  [plan doc](https://claude.ai/artifact/Q2JWAKtgYbekKkHi9yjNmZ), agreed
  with Mikita on 27 Oct.
- **Finish review, part 2** (27 Oct): drill misses count. A miss shows
  the word in its spot and you type its kana once; the retry comes after
  at least 5 other cards (answered steps fill in near the end, so pages of
  three words or fewer get a shorter gap); misses are
  kept per word and direction, and step 2 misses start a card at Hard (one)
  or Again (more). A drill survives Stop on the device. Migration
  `0005_drill_misses`: after pulling on the laptop, run
  `npm run db:migrate:local`.
- **Finish review, part 3** (27 Oct): leeches. A card's fourth lapse takes
  its word out of review; Home and the list ("Leeches only") show it, and
  its editor puts it on a fresh page (first in line; its cards start afresh
  on graduation, history kept), or saving a clearer meaning or a new memory
  hook lets it back in. Any word can have a memory hook, shown with the
  answer. Migration `0006_leeches` also
  flags words that already had 4 lapses: run `npm run db:migrate:local`.
- **Real use started** (27 Oct, step 6). Mikita's notes are collected in
  the project's feedback log; fixes were agreed on 31 Oct in the
  [fix plan](https://claude.ai/artifact/H46NxyUcsjqTXagLjNcf7k), three PRs.
- **Step 6 fixes, part 1** (31 Oct): the shuffled step never asks a word's
  two directions back to back, and a missed step isn't put back next to
  its other direction. After a wrong answer the only button is Continue,
  "Counted as Again", and a line explains Don't know against Show answer.
  API calls give up after 15 seconds (an import after 2 minutes); a slow
  save shows "Saving…", one lost on the way keeps the answer to send
  again, and a grade or check answer sent twice counts once.
  No migration.
- **Step 6 fixes, part 2** (1 Nov): words that stick. A card graded
  Again is typed once and comes back in the same review session until
  it's right once (practice, not graded). A young word's Good gap is at
  most double the last one (1, 2, 4, 8 days), Hard keeps the last gap,
  then FSRS takes over. No migration; cards already in review get the cap
  from their next review on.
- **Step 6 fixes, part 3** (1 Nov): practice that doesn't count. A page
  can hide its meanings or its Japanese and you turn cards over by tapping
  them, as often as you like, before step 1 (or any time). Practise
  (`#/practise`, from Pages › Learned) drills the words of one or more
  learned pages you pick, shuffled, with "Where is it on the page?" a tap
  away, and a learned page has "Practise this page"; it sends no grades,
  misses or schedule changes (only a furigana peek's kanji hint).
  Tapping a word on a page opens its memory hook, and a missed review card
  offers "Write a memory hook"; both show a compound in its dictionary
  parts (夜明け: 夜 "night" + 明け "dawn"; a verb at the end in its
  dictionary form, 入れず as 入れる, 利かず as 利く). No migration.
  On 3 Nov, "Study the page again" in a drill or practice got the same
  Hide meanings / Hide Japanese view (one shared `StudyPage`).
- **Dictionary screen, stage 1** (15 Nov; the
  [dictionary plan](https://claude.ai/artifact/7bHjFmsdtbGZ51pxADrGGv)
  of 3 Nov): a Dictionary tab (in Check's place; Check stays on Home's
  tile) to look a word up first and add it second. Results open an entry
  page (`#/dict/<seq>`) with readings, audio, other spellings, every
  meaning, a compound's parts as links, and where you have the word or
  Add to list. Inflected forms find their dictionary form (食べた, 構わない,
  大きくなかった; `shared/deinflect.ts`, which word parts now share). The
  query stays in the address, so Back returns to the results. "Add a
  word" (Home, a list) opens it; old `#/add` links still work. No
  migration, no new data.
- **Open feedback fixed** (2 Dec): Practise leaves leeches out, as review
  does, and names them with a link to give them a new approach. Practice is
  nudged to come after review, never blocked: while reviews are due, Practise
  and a learned page say "Review first"; after a review with misses, and on
  Practise, "Practise today's misses" (`#/practise/missed`, words graded
  Again in review today, from `GET /api/practise/missed`) drills just those.
  The dictionary searches on Enter (or Search), as on jisho, not as you
  type, then selects the word so the next one types over it; the box opens
  focused with its text selected (also coming Back from an entry). A part's entry has "← 夜明け" back to the
  entry you came from (`?from=` keeps the trail), with the results a tap
  away. No migration.
- **Kanji pages** (3 Dec; the
  [kanji plan](https://claude.ai/artifact/TMYgh5UJDi79NaRoWZq7oS), phase 1
  of 3, for the N4 kanji test on about 16 Dec): every kanji has a page
  (`#/kanji/構`) with meanings, readings, strokes, radical and parts, your
  own memory hook, your words written with it, and dictionary words
  starting with it. A word's kanji open their pages from its dictionary
  entry, its editor and the hook panel (in review they show without links),
  and `#kanji` in the Dictionary box shows only kanji. Data: KANJIDIC2 and
  KRADFILE in `shiori-dict` (`dict-migrations/0002_kanji`), loaded by the
  Dictionary workflow (run it by hand once after the merge, or wait for
  the night); on the laptop `npm run dict:download && npm run dict:build
  && npm run dict:load`. Migration `0007_kanji` (hooks): run
  `npm run db:migrate:local` after pulling.
- **Kanji test practice** (3 Dec, step 8): `#/kanji-test`, the class's
  lessons with Reading, Writing (drawing pad), Look-alikes and Meaning
  questions from your words; migration `0008_kanji_test`.
- **Kanji courses** (8 Dec, step 8's learning path, phase 1):
  `#/kanji-courses`, lessons built in the app and words linked to them;
  test practice reads its lessons from the course. Migration
  `0009_kanji_courses` (Sakura N4 seeded): run `npm run db:migrate:local`
  after pulling.
- **Kanji batches** (9 Dec, phase 2): each lesson's batches of three are
  learned on their own screen (introduction, then a check), and a lesson
  shows how many of its kanji are introduced (each kanji opens at the top
  of the page, 11 Dec). A word can be in several lessons. Migration `0010_kanji_introduced`: run `npm run db:migrate:local`
  after pulling.
- **Words in several lists** (9 Dec): a word you have joins another list
  when imported or added to it, or ticked in its editor or under its
  dictionary entry; its progress is the same in each. Migration
  `0011_list_words`: run `npm run db:migrate:local` after pulling.
- **Kanji review** (13 Dec, phase 3a): `#/kanji-review`, introduced
  kanji in FSRS along four sides (writing, meaning, on, kun). Migration
  `0012_kanji_cards`: run `npm run db:migrate:local` after pulling.
- **Lesson and summary tests** (16 Dec, phase 3b): a course's tests with
  a date and the lessons covered, readiness, Prepare, and Home counting
  down to the nearest. Migration `0013_kanji_tests` (the test date set so
  far becomes a test of the whole course): run `npm run db:migrate:local`
  after pulling.
- **Fixes (16 Dec)**: the drawing pad's strokes land under the pointer
  and stay sharp (its canvas got its height too); Renshuu custom lines
  without mastery import right (働く had come in with its definition as
  its reading: delete it and import the list again).
- **Add many words** (17 Dec, Mikita, after Renshuu's list tool):
  `#/dict/many` takes one word per line, looks each up in the dictionary,
  shows the best entry with "Pick another", and adds the ticked ones to a
  list with one button (words you have join it, none are doubled); from a
  kanji lesson they are linked to it too. Reached from the Dictionary, a
  list and a lesson. No migration.
- First iPhone feedback (25 Oct) is in: "Don't know" on review and drill
  cards, next words hidden in the in-order drill, "Study the page again",
  whole words on the grid, safer iOS speech. Sound on the iPhone still needs
  a recheck (silent switch off, volume up).

## Direction (26 Oct)

Mikita, 26 Oct: Shiori first becomes a **complete word learning tool**, and
only then a Japanese reading assistant. Each step should leave a feature you
can fully use, not several half-usable ones. So the Claude API (photo
capture) moves to the end of the word work, and the next steps fill the gaps
in the everyday loop: finding, adding, editing and arranging words.

What the word loop can't do yet:

- ~~See what's in a list, or find, edit or move a word.~~ Done in step 2.
- ~~Add one word.~~ Done in step 4 (from the dictionary).
- ~~Shape a page: drop a word with a similar meaning, pick the words yourself,
  or delete a page.~~ Done in step 3.
- ~~Handle leeches, show what each grade button does, or change the 20 new
  cards a day.~~ Done in step 5.

## Next steps, in order

Done: v0.1 core loop (import, check pass, pages, FSRS review, audio,
furigana), deploy on merge, backup and export (26 Oct; check the first
nightly copy shows in Settings), lists you manage with their own pace (26 Oct;
try it on the iPhone: the Lists tab, then a page from School and one from
Manga), Settings (26 Oct), words you can see and change (26 Oct), pages you shape
(26 Oct), dictionary (27 Oct; after the merge, run the Dictionary workflow
once by hand or wait for the night, then try Add a word on the iPhone),
finish review (27 Oct; try a page with a miss, and check Home for leeches).

### v0.2: a complete word tool

1. ~~**Settings.**~~ Done (26 Oct): one Settings screen for audio,
   furigana, page size, backup and import, so Home, Pages, Review and Lists
   are only about studying. Later settings (new cards a day, step 5) go here.
2. ~~**Words you can see and change.**~~ Done (26 Oct). Each list opens to
   its words, with a search box (kana, romaji, kanji or meaning) and filters
   by state (to check, waiting, on a page, learned, set aside). Edit a
   word's kanji, kana and meaning, move it to another list, set it aside or
   delete it, and check it again. This is the "review and edit list contents after the
   check" feedback (26 Oct). "Check again" undoes a check pass answer while
   the word has no page and no real reviews; after that, Again in review is
   the way back.
3. ~~**Pages you shape**~~ Done (26 Oct; Mikita's feedback). Pick a
   page's words from a list with the same search box (words still to check
   too), swap or take off a word on a page in step 1 (the next waiting word
   or one you pick takes its place), and delete a page (unfinished: its words
   wait again; learned: they keep their reviews). Words close in meaning are
   pointed out while picking and on a new page.
4. ~~**Dictionary**~~ Done (27 Oct; Mikita, 26 Oct: simpler import and word
   search). JMdict (jmdict-simplified) and JmdictFurigana, CC BY-SA 4.0,
   credited in Settings; no Jisho API. A separate D1 database with FTS5,
   loaded in resumable chunks within the free plan's 100k row writes a day.
   Add a word by kana, romaji, kanji or English (replacing Renshuu's
   Reading Buddy step); imports are matched to entries, keeping your
   meanings (Mikita, 27 Oct: imported translations stay as they are, added
   words take the dictionary's); words with no match are flagged in the
   check pass and their entry can be picked in the word's editor; furigana
   per kanji and "usually written in kana". Later: example sentences
   (v0.3) and kanji info (KANJIDIC) come from the same sources.
5. ~~**Finish review.**~~ Done (27 Oct), as agreed with Mikita
   ([plan doc](https://claude.ai/artifact/Q2JWAKtgYbekKkHi9yjNmZ)), in
   three PRs:
   - Grade intervals under the buttons with a guide in Settings, and new
     words a day (for pages) as a setting.
   - Drill misses that count (Mikita, 26 Oct: Renshuu repeats a missed
     question until you get it right, so you answer from short-term
     memory). Type the kana after a miss; the retry comes after at least
     5 other cards; step 2 misses start a card at Hard (one) or Again
     (more), per direction; a drill survives Stop.
   - Leeches (the same problem in review: the fix is more effort, not
     another look). 4 lapses take a word out of review until you put it
     on a fresh page, write a memory hook, fix it or set it aside.
6. **Use it for real.** Study only in Shiori for about two weeks, add words
   from reading with the dictionary, and fix what gets in the way. Then
   decide how much care study data needs once you rely on it (for example
   checking a restore now and then) before moving on. Fixes from the first
   three days, agreed with Mikita on 31 Oct
   ([fix plan](https://claude.ai/artifact/H46NxyUcsjqTXagLjNcf7k)):
   - ~~Quick fixes: drill order, clearer review buttons, slow saves.~~ Done
     (31 Oct).
   - ~~Words that stick: same-day relearning and gentler first gaps.~~
     Done (1 Nov).
   - ~~Practice that doesn't count: test yourself on a page's first view
     (meanings hidden, tap to flip), practise one or several learned pages
     you pick (nothing saved), and write a memory hook right on the page or
     after a miss, with a compound shown in its parts.~~ Done (1 Nov).
7. **Dictionary screen** (Mikita, 28 and 31 Oct; plan agreed 15 Nov:
   [dictionary plan](https://claude.ai/artifact/7bHjFmsdtbGZ51pxADrGGv)),
   in three stages:
   - ~~Stage 1: a Dictionary screen for words.~~ Done (15 Nov): search,
     entry page, add from the entry, compounds in parts, inflected forms.
     Links from the page grid and review cards come next to it.
   - ~~Stage 2: kanji entries.~~ Done (3 Dec) as phase 1 of the kanji
     plan (step 8).
   - Stage 3 (with v0.3 sentences): one JMdict reload for "words
     containing 構" anywhere, "See also" links and example sentences.

8. **Kanji for the N4 test** (Mikita, 2 Dec; test on about 16 Dec;
   [kanji plan](https://claude.ai/artifact/TMYgh5UJDi79NaRoWZq7oS)):
   - ~~Phase 1: kanji pages and links.~~ Done (3 Dec).
   - ~~Phase 2: test practice.~~ Done (3 Dec): `#/kanji-test` with the
     class's 200 kanji by lesson, each Now or Later, and Reading (typed,
     naming the trap), Writing (on paper), Look-alikes and Meaning
     questions from the words in Sakura Kanji Vocab. Nothing goes to FSRS.
     After an answer, all the word's kanji show, each test kanji with its
     lesson (3 Dec, Mikita).
     Next: Mikita uses it until the test, and imports the rest of the
     class kanji vocab into that list.
   - ~~Kanji by reading~~ (Mikita, 3 Dec): done (3 Dec), kou #kanji or
     こう #kanji in the Dictionary. Searching kanji by English meaning is
     still to come.
   - ~~Stroke order~~ (Mikita, 3 Dec): done (3 Dec) from KanjiVG, on the
     kanji page and after a Writing question, folded away until opened.
   - ~~Box every kanji you should know~~ (Mikita, 3 Dec): done (3 Dec),
     Writing boxes the test's Now kanji and other kanji you know, not
     only the ones asked.
   - ~~Drawing pad~~ (Mikita, 3 Dec): done (3 Dec), squares to write a
     Writing question's kanji in with a finger.
   - ~~Shorter goes, and Continue~~ (Mikita, 8 Dec): done (8 Dec), 20, 40
     or all questions per go, and an unfinished go carries on after a
     reload.
   - ~~Bigger drawing squares~~ (Mikita, 8 Dec): done (8 Dec), one kanji
     gets most of the phone's width, a stroke past the edge no longer
     selects the page, and the squares follow the kanji to write once your
     known kanji load.
   - **Kanji learning path** (Mikita, 8 Dec;
     [plan](https://claude.ai/artifact/7VTGLGgXSunDX2DQkVfDAf)): kanji
     learned like word pages, course by course (Sakura N4 now, N3 later).
     - ~~Phase 1: courses, lessons and lesson words.~~ Done (8 Dec):
       `#/kanji-courses`. Sakura N4 starts with its 20 lessons (migration
       `0009_kanji_courses`: run `npm run db:migrate:local` on the Mac).
       Lessons are made in the app: kanji typed or found by reading on the
       lesson page, or "Add to a lesson" on a kanji's page. Words are
       linked one at a time (Kanji lessons in a word's editor; a word can be in
       several lessons, Mikita, 9 Dec), a list at
       once (Link words to lessons: each word proposed for the latest
       lesson of its kanji, you check), or by importing a Renshuu list into
       a lesson. Test practice reads its lessons from the course and asks
       the linked words too. Not yet: a lesson dropdown on a dictionary
       entry.
     - ~~Phase 2: batch introductions.~~ Done (9 Dec): a lesson's
       batches each have Learn (`#/kanji-lessons/5/batches/2`): each kanji
       with its strokes, readings (the ones its lesson words use in bold),
       those words, your hook, a trace over a faint copy and a write from
       memory; then a check (read, write and look-alikes for up to two
       words a kanji, the meaning for a kanji without words). Through the
       check, the batch's kanji are introduced (migration
       `0010_kanji_introduced`). "I know these" marks a lesson known at
       once. Sakura N4 goes through them as a refresher. Not yet: a missed
       kanji asking for one more trace.
     - Phase 3a: ~~kanji review~~ Done (13 Dec, PR #35; to merge after
       the test unless Mikita says otherwise): introduced kanji get FSRS cards for four sides
       (writing with strokes, meaning, on, kun), asked together per kanji
       and graded each on its own (`#/kanji-review`, Home shows how many
       are due), up to 10 new kanji a day, from the day after the batch
       (which counts as each side's first review: gaps 1, 2, 4, 8 days).
       Readings asked are those the lesson's words use; a kanji's page can
       switch one on or off. Migration `0012_kanji_cards`: run
       `npm run db:migrate:local` after pulling. Not yet: kanji leeches.
     - Phase 3b: ~~tests by scope~~ Done (16 Dec, PR #36 after #35;
       to merge after the test): tests of a lesson or many (lesson and
       summary tests), each with a date, readiness per lesson and test,
       Prepare to practise its lessons, and Home counting down to the
       nearest. Migration `0013_kanji_tests` keeps the test date set so
       far as a test of the whole course.
     - Phase 4: N3.

9. **The dictionary from anywhere** (Mikita, 3 Dec): look a word or kanji
   up without leaving what you're doing. Today the Dictionary is a tab,
   and going there ends a review, a page drill or kanji practice. Instead,
   a dictionary button on every screen opens it over the current one (a
   sheet on the iPhone, a side panel on the laptop), with search, entries
   and kanji pages inside it; closing it returns to the same card with
   nothing lost. Open: whether "Add to list" works from the sheet in the
   middle of a review (probably yes, as it doesn't touch the session), and
   whether links inside it (a word in its list) are off there, as the
   kanji strip's are in review.

### v0.3: deeper word knowledge

- **Sentences per word** (Mikita, 25 Oct): a word → sentences table
  (sentence, source, note) instead of one sentence column. Sentences are
  typed or pasted by hand, or picked from the Tatoeba examples that
  jmdict-simplified ships.
- **Cloze cards** from those sentences, and **new-context cards** (the same
  word in a fresh sentence once it's mature).
- **Kanji reading cards** (on and kun) as their own study vector, seeded from
  `kanji_hints` and the Still learning list, with separate grades. Marugoto
  batches of 10 kanji over about 6 weeks become a kanji list with a focus
  date. (Focus and weekly targets for school vocabulary already work through
  Lists. Topic blocks of about 3 months, before a test, use the same focus.)

### v0.4: reading assistant

- **Capture while reading** (original
  [plan doc](https://claude.ai/artifact/1J233eFb8H61zr7WbEZXas)): a photo of
  a manga panel goes to Claude (called only from the Worker, with its own API
  key; Pro doesn't include API access), which explains it and proposes
  words. Words are matched to dictionary entries, go into a list and are
  tagged with their `source` (the manga and panel), and the panel's
  sentence is saved with each word. Roughly $0.05 per panel. This is
  the first paid service, so it needs its own decision.

### Later

- **Jidoushi/tadoushi pairs** (Mikita, 28 Oct): help learning
  intransitive/transitive verb pairs (開く/開ける). Needs its own design: how
  a pair is linked and what a pair card asks. Fits next to v0.3's cards.
- **Listening** from YouTube clips, if feasible; otherwise keep it separate.
- **Grammar map**: one structure that ties grammar points together. It needs
  its own design pass before any code.

## Open questions

- A hint system for review cards (beyond the page hint and furigana), asked
  for on 25 Oct as a future improvement: what hints, and what they cost.
- Should the N5/N4 kanji lists be editable in bulk, or are "Also known" and
  "Still learning" enough?
- Should a device's page size and audio defaults depend on the device, for
  example audio off on the laptop?
- Should FSRS parameters be refit from `review_log` once there's enough
  history?

## Working agreements

- Development happens on a branch with a PR into `main`. Run `/code-review-ad`
  (on the Mac, through Remote Control) and check its findings before merging.
- Commit subject lines and PR titles start with a Conventional Commits
  prefix (`feat:`, `fix:`, `docs:`, `ci:`, `chore:`...) and end with an emoji
  that fits the change (prefixes from 25 Oct on). Don't rewrite
  pushed commits.
- Don't change or skip tests to make them pass. Report failures with their
  output.
- Keep this file current: update **Status** and tick off **Next steps** in the
  same PR that changes them.
