# Shiori plan

Where the project stands and what comes next. Start here when picking the work
back up. For how the app works, see [DESIGN.md](DESIGN.md); for how it got
here (status notes and finished steps up to 17 Dec 2026), see
[HISTORY.md](HISTORY.md).

## Status (2027-01-02)

- **Running** at `https://shiori.nikagra.workers.dev`, behind Cloudflare
  Access. `.github/workflows/ci.yml` checks every PR and deploys `main` after
  each merge, applying new migrations to the cloud D1. Mikita uses it from the
  iPhone's Home Screen and the laptop. A nightly backup goes to the private R2
  bucket `shiori-backups`; Settings › Backup downloads one by hand.
- **The laptop is the development copy.** `npm run dev` uses its own database
  in `.wrangler/state` (never reset it); end-to-end tests use `.wrangler/e2e`.
  After pulling a change with a migration, run `npm run db:migrate:local`. The
  dictionary loads with `npm run dict:download && npm run dict:build && npm run
  dict:load`.
- **Words**: import from Renshuu, the check pass, lists with their own pace,
  pages (in order, then shuffled), FSRS review with leeches and same-day
  relearning, practice that doesn't count, memory hooks, furigana with peeks,
  audio, a word in several lists, Add many words.
- **Dictionary**: JMdict with per-kanji furigana and KANJIDIC2 in the
  `shiori-dict` database, a dictionary (the search icon at the top) with entries, compounds in parts,
  inflected forms and kanji pages (by reading too).
- **Kanji**: courses with lessons built in the app (Sakura N4, 20 lessons),
  words linked to lessons, batches of three to learn, FSRS review of
  writing, meaning and each reading (a reading asked inside one of your
  words, the word's meaning as a hint that caps at Hard; a missed reading
  is typed and a missed writing traced once while it shows), test practice, and lesson and summary tests with readiness.
- **Pairs**: sets of pairs learned as one item (jidoushi first), Mikita's
  53 to start, learned a group at a time and reviewed both ways as part of
  the daily review, and a set's test practice in the school test's shape,
  its sentences with furigana from readings you write in.
- **Listening**: JLPT practice tests from YouTube, a question at a time,
  heard once; three a day on Today with a streak, the answer and what was
  said after you pick, again slower; what decides it and why not the
  others, the question's words to add to a list, the level of the day
  (N4 first), and every two weeks an exam: a whole test you haven't heard,
  each answer timed. Tests come in as a file drafted from a video's captions
  (`npm run listening:draft`).
- **Reading**: a chapter of a manga or book read beside your own paper
  copy, page by page and bubble by bubble: furigana over kanji you don't
  know, the words to add to Manga or Books, grammar with its JLPT level (N3
  and up for later), and a translation you open once you've tried.
  Chapters come in as a file prepared from photos of the pages. Their
  grammar notes open their point on the grammar map.
- **Easy news**: NHK's easy Japanese news (NEWS WEB EASY) now and then,
  never a daily task: a card on Reading opens the site, takes a story's
  words to a News list, and notes a story read; Today shows a line, until
  answered, when a week has passed without a story.
- **Grammar**: a map of N5 and N4 grammar under Study: building blocks
  (verb, adjective and noun forms, plain and polite, particles) and 18
  families by what you want to say, 137 points, each with how it attaches
  to each kind of word, examples, and your state (Not yet, At school, I
  know it); where two are easy to mix up, how to tell them apart. The
  dictionary's search finds points.
- **Real use**: Mikita studies in Shiori and had the N4 kanji summary
  test back on 17 Dec: 43/71
  ([analysis](https://claude.ai/artifact/CMtgeRWA1nRNZiG6p2jqhS)).

## Direction

- 26 Oct: Shiori first becomes a complete word learning tool, and only then
  a Japanese reading assistant. Each step should leave a feature you can
  fully use, not several half-usable ones. Claude API features come last.
- 17 Dec: over the Christmas break, step back for clean-up and a redesign.
  Words, kanji and verb pairs become three equal kinds of practice, each with
  a small unit to learn, review that counts and practice that doesn't, and
  one daily review covers all three
  ([plan](https://claude.ai/artifact/3MNxkbyc5f8QAngXcyujt2)).

## Next steps, in order

### Christmas clean-up and redesign (17 Dec)

From the [plan](https://claude.ai/artifact/3MNxkbyc5f8QAngXcyujt2), in this
order (Mikita chose safety and tidying first):

1. ~~**Safety and tidying.**~~ Done (17 Dec): npm audit fixes (a critical
   Vite dev-server advisory among them), Dependabot for npm, this file
   trimmed (history moved to HISTORY.md). Still to decide: deleting old
   merged branches, and dropping test practice's fallback to the course's
   whole word list once lessons' words are linked.
2. ~~**One review engine, buttons and layout.**~~ Done (17 Dec): word and
   kanji review share their session, grading, saving and keys, with the same
   buttons in the same place; Home shows both reviews as matching tiles;
   deletes are a quiet danger button, at a screen's end when they delete the
   screen (Delete lesson no longer borrows the Again button); back links are
   all "‹ …" at the top left. See "Screens: shared shapes" in DESIGN.md.
3. ~~**Navigation and Today.**~~ Done (18 Dec, after Mikita's OK on the
   sketch): bottom bar Today · Words · Kanji (Pairs joined with step 5), the
   dictionary and Settings as icons in the top bar. Today merges Home and
   Review: one "Start review" for words then kanji (`#/review?then=kanji`),
   Only words / Only kanji, Learn new per type (the page under way or the
   next list; the course's next batch), the test coming up. Words holds
   pages, practice and lists; Kanji holds each course with its next batch,
   and test practice. Still to do with pairs or later: kanji vocabulary in
   one place (the test's course-list fallback stays, Mikita 17 Dec) and a
   batch leading to a page of its lesson's words.
4. ~~**The dictionary from anywhere**~~ Done (18 Dec): the search icon,
   and any link to the dictionary or a kanji's page, open a sheet over the
   current screen (a side panel on the laptop); a review waits underneath
   on the same card, and its keys rest while the sheet is open. Add to list
   works in it; a link out of it (a word in its list) closes it and goes
   there. Review cards' kanji and a hook's parts are links again, and so
   are the kanji panels in kanji review, test practice and batch checks
   (26 Dec); in test practice, closing the sheet gives Next its focus back. Later:
   dictionary links from the page grid, and the phone's Back closing the
   sheet (now it leaves the screen underneath).
5. **Pairs** (Mikita, 28 Oct, 17-19 Dec;
   [plan](https://claude.ai/artifact/6WHHpxipHtqr3MM43yRHpz), agreed 19 Dec):
   a pair is learned as one item, always in its order: jidoushi then
   tadoushi (開く・開ける), the giving side first for two directions
   (貸す・借りる), and confusable words (自転車・自動車), kept apart but not learned in order. Phases:
   - Phase 1, pairs and pair sets (PR 52, 19 Dec): a Pairs tab with sets
     you define (Mikita's 53 pairs come as "My pairs"), each set as a
     notepad (the pair next to its meanings, hide one side, tap to turn
     over), a pair's editor (its two words from the dictionary or typed,
     its kind, hook, test sentences and sets), and a word's pairs on its
     editor and its dictionary entry. A pair adds nothing to a list.
     Migration `0014_pairs`: run `npm run db:migrate:local` after pulling.
     Not yet: proposing a partner from the dictionary's vi/vt tags.
   - Phase 2a, learn and review (PR 57, 22 Dec): a set's pairs in groups
     of three (`#/pair-sets/1/groups/1`: the group as a notepad with hooks
     and sentences, then a check that has you type each pair in its order
     from its meanings, a miss typed once and back later; or "I know
     these"), two FSRS cards per pair (pair → meanings, meanings → pair
     typed in order, one a day), `#/pair-review`, the last part of Today's
     daily review (`#/review?then=kanji,pairs`), with Only pairs there and
     a Review card on the Pairs tab. Confusable pairs get no cards. Migration
     `0016_pair_cards`: run `npm run db:migrate:local` after pulling.
   - Phase 2b, test practice (PR 58, 22 Dec): `#/pair-sets/1/test`, the
     school sheet: five pairs of the set with a sentence a side, jidoushi
     left and tadoushi right, each a sentence with a box for the verb and an
     English hint for the form; checked at once, the dictionary form marked
     "right verb, wrong form"; each side's last answer kept, so missed pairs
     come first next time; no review grades. Migration `0017_pair_practice`:
     run `npm run db:migrate:local` after pulling.
   - Furigana in test sentences (PR 60, 22 Dec): a reading in brackets after its
     kanji (授業[じゅぎょう]) shows as furigana over kanji you don't know
     yet, on the test sheet, in review and on the notepad; the pair editor
     shows a preview. No migration.
   - Sentences for "My pairs" (23 Dec): one a side for all 53 pairs, so its
     test practice works from the start. Written by Claude and checked in
     two separate Claude reviews, not by a native speaker. Migration
     `0018_my_pairs_sentences`: run `npm run db:migrate:local` after pulling.
   - Phase 3: a set's tests with a date, and pair leeches if needed.
     ている/てある is left out for now (Mikita, 19 Dec).
6. **From the test**: ~~confusable choices~~ done (22 Dec): Look-alikes
   also offers kanji that read or mean the same and other words of yours
   sharing a kanji, not only shapes; and the word with its okurigana cut
   wrong. Words missed over the last 30 days can be practised
   (#/practise/lately). Still to do: the same for pairs, and for kanji
   outside test practice's "weakest first".
7. **Worker code by area** (done): a file per area, as the kanji code
   already was; `worker/db.ts` keeps what they share.

### Listening, JLPT style (22-23 Dec)

Mikita, 22 Dec: listening is his weakest skill (N5 passed, N4 not yet;
even N5 is hard on one listen), and he wants a regular habit so the next N4
isn't a gamble. Plan agreed: try one video first, build after pairs. The
trial (one N5 test of The Nihongo Nook's 59 N5 and 51 N4) showed YouTube's
automatic captions mark every question (問題, [ベル], 1番), so the times
can be drafted; the text needs a short check by ear, and the answers are
only on screen.

1. ~~Listening on Today~~ Done (23 Dec): a Listening tab and a card on
   Today, three questions a day heard once (the player has no controls),
   the answer (or, when the file lacks it, you tell it from the video,
   once), what was said, Listen again and Slower, and days in a row.
   Migration `0019_listening`: **run `npm run db:migrate:local` after
   pulling**. Getting captions needs yt-dlp on the Mac
   (`--extractor-args youtube:player_client=android_vr`); the repository
   holds no transcripts (it's public).
   Fixed after Mikita's first try on the iPhone (24 Dec): the video
   didn't stop there and played on into the next question. It now stops
   at the question's end even when the iPhone ignores the jump to it, a
   tap on the video plays the question, and "Too early / Too late" moves
   and keeps a question's end. Each question now runs to the question
   asked again; the video shows its answer in the pause after it, and
   "Show it in the video" stops before the next question's bell (29 Dec).
   The day's questions come from the hardest level with questions left
   (N4 once an N4 test is added), or the level chosen on the tab. First N4
   test file: The Nihongo Nook's first N4 video (28 questions).
2. Why the other answers are wrong (rejected, changed, another person or
   time), the key sentence again with its text, missed words to a list,
   and which trap catches you most. Plan:
   https://claude.ai/artifact/NVRo9x1cbPYYWW3tSZgLQz (29 Dec; English
   explanations, Claude drafts parts 3-4 answers, words to a "Listening"
   list). Part 1 (29 Dec): notes in the file, what decides it with "Hear it
   again", why not the others, "The video shows another answer". Migration
   `0021_listening_notes`: **run `npm run db:migrate:local` after
   pulling**. Part 2 (29 Dec): a question's words after it, the ones you
   have greyed; a tap opens it in the dictionary sheet, to add to the
   Listening list. Migration `0022_listening_words`: **run `npm run
   db:migrate:local` after pulling**. Part 3 (29 Dec): "What catches you"
   on the Listening tab, your first answers by part and the traps your
   wrong ones fell into, with a round of questions with the trap that
   catches you most (#/listening/go?trap=…). Step 2 is done.
3. N4 tests and a whole section timed, every two weeks or so. Later,
   maybe: dialogues written from your words and read by a voice.
   N4 tests 2 and 3 (30 Dec): their captions have no bells, so the draft
   now takes the pause before a question (or "では始めます") for one;
   files in the project's files, with notes, words and parts 3-4 answers.
   The exam (30 Dec): every 14 days a whole test you haven't heard (the
   newest of the day's level, which the day's questions leave aside), each
   question once with 12 s (parts 1-2) or 8 s (3-4) to answer, then the
   score by part and the answers gone through; Today says when one is
   due. Migration `0024_listening_exams`: **run `npm run db:migrate:local`
   after pulling**. **To check on the iPhone**: that each question after
   the first plays by itself.

### Reading manga and books (29 Dec)

Mikita, 29 Dec: reading support prepared ahead, as listening is (photos or
a scan of his own copy), with no paid service at first. Trial on three
pages of Kimetsu no Yaiba 1 (phone photos): Claude read every bubble right,
checked by a second agent; mokuro (free manga OCR, run in the cloud) found
every bubble but got 4 texts wrong and added noise. So Claude prepares
chapters from photos in the project, under the Pro plan, and a second
agent checks them. Mikita agreed to the shape of the companion (a sample
for two pages) and to grammar tagged N5/N4/N3. Files and photos stay in
the project's files, never in the repository (it's public).

1. Chapters to read (29 Dec): a Reading tab, a chapter file added there,
   a page at a time with its bubbles (text with furigana, words to the
   dictionary sheet and Manga or Books, grammar with its level, N3 and up
   folded "For later", the translation behind a button), and the page you're
   on kept. Migration `0023_reading`: **run `npm run db:migrate:local`
   after pulling**.
2. Next: a word added from a bubble keeps its sentence and the chapter
   as its source (with v0.3 sentences per word); the grammar met while
   reading gathered by level, towards the grammar map.

### Easy news from NHK (2 Jan)

Mikita, 2 Jan: NHK News Web Easy was recommended to him, but a regular
reading habit is hard to keep, and the overall load is already big: about
one story a week, or no time limit at all, and only stories he cares about
(politics, technology, space). The site is now NHKやさしいことばニュース under
NHK ONE, has no public feed (its list answers 401 without a session token)
and forbids copying its text, and Mikita found no topic sections on it. So Shiori
keeps no story, in the repository or the database: an "Easy news" card on
Reading opens the site, "I read one" notes the date only (no streak, no
goal), "Add words from a story" opens Add many words for a News list, and
Today shows one line, until answered, from the start and after 7 days
without a story or a "Not now" (his pick; a box on the card turns it
off). With the News list archived, Add many words offers your last list. Kept in the settings table, so no
migration. Later, only if stories are too hard alone: a few prepared like
Reading's chapters, in the project's files only.

### Four tabs: Today, Study, Listening, Reading (1 Jan)

Mikita: the bottom bar had grown to six tabs again, while he mostly uses
Today; Words, Kanji and Pairs can be a step further away. They now sit
under one Study tab (`#/study`), a card each with its next thing to learn
(the page, each course's next batch, the next pair group) and its heading
opening its screens, which say "‹ Study" at the top and keep Study marked
in the bar. Kanji test practice is on the Kanji card. Today's Learn new
rows still go straight to the next thing. Grammar has its card on Study
(below), so the bar doesn't grow again. No migration.

### Grammar map (1 Jan)

Mikita, 1 Jan: past grammar learning was fragmented (one way to give a
reason, the next a year later, the first forgotten and never set against
the second). Plan and sketch, agreed the same day
([plan](https://claude.ai/artifact/Lydhce9wF7ytnwxHRBq6mF)): families by
meaning (his pick over a tree by form), and under them building blocks,
the forms that mean little alone (Mikita: nouns and adjectives too, not
only verbs).

1. The map (1 Jan): `#/grammar` under Study, a family side by side
   (`#/grammar/reasons`), a point or block (`#/grammar/node`) with its
   forms per kind of word linking to their blocks, a block's "Used in",
   examples, "Don't mix up", and your state. Reading's grammar notes open
   their point in the sheet (by pattern, or the `point` a chapter file
   names: 言われた → `v-pass`); the dictionary's search lists matching
   points. Content drafted by Claude and checked by a second agent.
   Migration `0025_grammar`: **run `npm run db:migrate:local` after
   pulling**.
2. Next: "Met in" (the sentences from your chapters, later listening, where
   a point came up) and a school set: the points of the next topic test
   with its date, counted down on Today (asked: which Marugoto book and
   lesson).
3. Then: practice. A family learned as a unit, blocks first (type the form
   of a word you know), then sentences with a gap to pick the family's
   right point and to type the form; FSRS cards in the daily review, with a
   way to leave them out. Old and new points of a family are mixed, so a
   point learned later brings back its neighbours.

### A word's kanji questions apart (1 Jan)

Mikita: the batch check asked one word from several angles one right after
another (writing, then its look-alikes), so the second answered itself. Now
a word's questions are kept at least four others apart to the end of a go
where the batch has words enough (a batch of three kanji has about five),
asked writing, then look-alikes, then reading; two words sharing a kanji
don't sit together where that costs no word its gap. The same in shuffled
test practice and in a go through the missed ones, and a miss comes back
away from its word's other questions. Kanji review already asks writing
and the rest on different days. Still open: weakest first isn't spread
(a word missed in all three kinds comes back to back), and if a small
batch still feels too close, one angle of a word could wait for the next
day.

### The tab bar on the iPhone (30 Dec)

Mikita: on the Listening tab and in a listening session the bottom bar sat
mid-screen and moved up as the page scrolled. It went away after he
restarted the app and signed in to Cloudflare again, with no code change:
likely a stuck iPhone web view; the cause wasn't found. As a safeguard
for six tabs (four since 1 Jan), a tab can now shrink below its label (cut with an
ellipsis). If it comes back: note what came just before (back from the
background, a file picked, signed out) and whether other tabs show it.

### Fairer leeches (27 Dec)

Mikita: misses never stopped adding up, so any word could end as a leech;
reset the count after a few right answers. Three right answers in a row on
a card (Hard, Good or Easy, without a page peek; three is Claude's pick)
now count its lapses afresh, as letting a leech back in does.
Migration `0020_review_log_card` (an index): **run `npm run
db:migrate:local` after pulling**. A near miss ("aseba" for "esaba",
syllables swapped) is neither a typo nor a plain miss: "Almost" grades it
Again without counting towards a leech (Mikita's pick). Since 28 Dec it
and "It was a typo" sit behind an arrow beside Continue, as GitHub's merge
button, instead of as links under it.

### Kanji readings through words (21 Dec)

Mikita: bare kun readings were hard to hold, and words anchor readings; the
goal is to recognise and read words. Each reading a kanji needs is now its
own card, asked inside one of your words that reads it so (明るい for あか,
説明 for メイ), a different word each time where several fit, words you
know first, from any lesson or list (lesson words you don't know yet only
while none fits). Migration
`0015_kanji_reading_cards`: **run `npm run db:migrate:local` after
pulling**. Existing on/kun schedules carry over to each reading; a reading
added later starts fresh.

### Still open from v0.2

- Dictionary stage 3 (with v0.3 sentences): one JMdict reload for "words
  containing 構" anywhere, "See also" links and example sentences.
- Kanji: N3 course (phase 4), kanji leeches, a lesson dropdown on a
  dictionary entry, searching kanji by English meaning, and a missed kanji
  in a batch check asking for one more trace.
- Sound on the iPhone needs a recheck (silent switch off, volume up).
- Once Shiori is relied on: decide how much care study data needs (for
  example checking a restore now and then).
- The laptop's `.wrangler/state-test-backup-20261025` holds only test data
  and can be deleted.

### v0.3: deeper word knowledge

- **Sentences per word** (Mikita, 25 Oct): a word → sentences table
  (sentence, source, note) instead of one sentence column. Sentences are
  typed or pasted by hand, or picked from the Tatoeba examples that
  jmdict-simplified ships.
- **Cloze cards** from those sentences, and **new-context cards** (the same
  word in a fresh sentence once it's mature).
- ~~**Kanji reading cards**~~ Done (13 Dec) as kanji review: on, kun,
  meaning and writing, each with its own FSRS card.
- **School kanji pace**: Marugoto batches of 10 kanji over about 6 weeks
  become a kanji list with a focus date. (Focus and weekly targets for school
  vocabulary already work through Lists. Topic blocks of about 3 months,
  before a test, use the same focus.)

### v0.4: reading assistant

- Chapters prepared ahead without a paid service come first (Reading
  manga and books, above).
- **Capture while reading** (original
  [plan doc](https://claude.ai/artifact/1J233eFb8H61zr7WbEZXas)): a photo of
  a manga panel goes to Claude (called only from the Worker, with its own API
  key; Pro doesn't include API access), which explains it and proposes
  words. Words are matched to dictionary entries, go into a list and are
  tagged with their `source` (the manga and panel), and the panel's
  sentence is saved with each word. Roughly $0.05 per panel. This is
  the first paid service, so it needs its own decision.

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
