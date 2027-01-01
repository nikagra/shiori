import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { DictSheet, isDictRoute, isGrammarRoute, isSheetRoute, opensInSheet, SHEET_CLOSED, type Place } from './components/DictSheet';
import { GrammarMap, GrammarPage } from './screens/Grammar';
import { Home } from './screens/Home';
import { Study } from './screens/Study';
import { Import } from './screens/Import';
import { AddMany } from './screens/AddMany';
import { Triage } from './screens/Triage';
import { Pages } from './screens/Pages';
import { PageView } from './screens/PageView';
import { PagePicker } from './screens/PagePicker';
import { Review } from './screens/Review';
import { Lists } from './screens/Lists';
import { ListWords } from './screens/ListWords';
import { Settings } from './screens/Settings';
import { Dictionary, DictEntryPage } from './screens/Dictionary';
import { fromParam, idParam, listParam, readHash, trapParam } from './nav';
import { Practice } from './screens/Practice';
import { KanjiTest } from './screens/KanjiTest';
import { KanjiPage } from './screens/KanjiPage';
import { KanjiCourse, KanjiCourses, LinkWords } from './screens/KanjiCourses';
import { KanjiLesson } from './screens/KanjiLesson';
import { KanjiBatch } from './screens/KanjiBatch';
import { KanjiReview } from './screens/KanjiReview';
import { Pairs, PairSet } from './screens/Pairs';
import { PairGroup } from './screens/PairGroup';
import { PairReview } from './screens/PairReview';
import { PairTest } from './screens/PairTest';
import { thenParam } from './components/dailyReview';
import { PairEditor } from './screens/PairEditor';
import { Listening } from './screens/Listening';
import { ListeningSession } from './screens/ListeningSession';
import { ListeningExamResults, ListeningExamReview, ListeningExamRun } from './screens/ListeningExam';
import { Reading } from './screens/Reading';
import { ReadingChapter } from './screens/ReadingChapter';
import { stopSpeaking } from './speech';

// Hash routes: #/ (Today), #/study (the Study tab: words, kanji, pairs), #/review (#/review?then=kanji,pairs goes on to kanji, then pairs after; #/kanji-review?then=pairs the same), #/words (Words; #/pages the same), #/pages, #/pages/3, #/pages/new (pick the words; #/pages/new/2 from list 2), #/lists, #/lists/2 (its words; #/lists/2/leeches its leeches), #/check, #/settings,
// #/practise (pick learned pages to practise; #/practise/3,5 practises those pages; #/practise/missed today's review misses, #/practise/lately the last month's),
// #/settings/backup, #/settings/grading (scrolled to that section), #/settings/import,
// #/dict?q=食べた&list=2 (the dictionary: what you searched for, the list to add to), #/dict/1358280 (an entry, with the same ?q and ?list),
// #/dict/many?list=2&lesson=5 (add many words at once, to a list or into a kanji lesson),
// #/kanji/構 (a kanji's page), #/kanji-test (kanji test practice), #/kanji-review (today's kanji, each side due), #/kanji-courses (Kanji: kanji courses; #/kanji-courses/1 one course,
// #/listening (the Listening tab: today's questions, the tests, adding them; #/listening/go today's questions, ?more=3 that many more, ?trap=changed a practice round of that trap; #/listening/exam the exam, #/listening/exams/:id its score, /review its answers),
// #/reading (the Reading tab: the chapters, adding them; #/reading/3?page=2 a chapter to read, on its second page),
// #/pairs (Pairs: pair sets; #/pairs/3?set=1 a pair's editor, opened from set 1), #/pair-sets/1 (a set's pairs; #/pair-sets/1/new a new pair in it; #/pair-sets/1/groups/2 its second group to learn; #/pair-sets/1/test its test practice), #/pair-review (today's pairs),
// #/kanji-courses/1/link?list=2 linking a list's words to its lessons), #/kanji-lessons/5 (a lesson; #/kanji-lessons/5/batches/2 its second batch to learn), #/settings/import?lesson=5 (import into a lesson), #/lists/2?word=15 (a list with that word open); old #/add and #/add/2 links open the dictionary.

/** The route, and `visit`, which counts address changes: a screen keyed on it starts afresh each time you go to it (the Dictionary tab clears the search). */
let visits = 0;
function useHashRoute() {
  const read = () => ({ ...readHash(), visit: ++visits });
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      // A word from the screen you left isn't said on the next one.
      stopSpeaking();
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/**
 * The bottom bar: Today, where the day's practice is; Study, the home of each
 * kind you learn (words, kanji, pairs; later grammar), each with its own
 * screens; and Listening and Reading (Mikita, 1 Jan 2027: six tabs were too
 * many, and he mostly uses Today). The dictionary and settings are in the top
 * bar. `sections` are the screens each tab holds, so it shows as the one you
 * are in.
 */
const TABS = [
  { href: '#/', label: 'Today', sections: ['', 'review', 'kanji-review', 'pair-review', 'check'] },
  {
    href: '#/study',
    label: 'Study',
    sections: ['study', 'words', 'pages', 'practise', 'lists', 'kanji-courses', 'kanji-lessons', 'kanji-test', 'kanji', 'pairs', 'pair-sets', 'grammar'],
  },
  { href: '#/listening', label: 'Listening', sections: ['listening'] },
  { href: '#/reading', label: 'Reading', sections: ['reading'] },
] as const;

const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </svg>
);

/** A cog with six square teeth, centred, so it doesn't read as a sun (Mikita, 18 Dec). */
const SettingsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M18.9 8.9 21.6 9.2 21.6 14.8 18.9 15.1 18.2 16.5 19.2 18.9 14.4 21.7 12.8 19.6 11.2 19.6 9.6 21.7 4.8 18.9 5.8 16.5 5.1 15.1 2.4 14.8 2.4 9.2 5.1 8.9 5.8 7.5 4.8 5.1 9.6 2.3 11.2 4.4 12.8 4.4 14.4 2.3 19.2 5.1 18.2 7.5Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/**
 * The dictionary's screens, on their page or in the sheet: the search
 * (#/dict?q=…&list=…), an entry (#/dict/1358280) and a kanji's page
 * (#/kanji/構; #/kanji alone is the search for kanji). `key` starts a screen afresh.
 */
function dictScreen(section: string, id: string | undefined, params: URLSearchParams, key: number, list = listParam(params)) {
  if (isGrammarRoute([section, id ?? ''])) return <GrammarPage key={`${key}/${id}`} id={id!} />;
  const q = params.get('q') ?? '';
  if (section === 'kanji') return id ? <KanjiPage key={`${key}/${id}`} literal={id} /> : <Dictionary key={key} q="#kanji" list={null} />;
  return id ? <DictEntryPage key={`${key}/${id}`} seq={Number(id)} ctx={{ q, list, from: fromParam(params) }} /> : <Dictionary key={key} q={q} list={list} />;
}

/**
 * The dictionary sheet: its trail of places, the last one shown, or null
 * when it's closed. Any change of address (a link out of it, Back) closes it.
 */
function useDictSheet(onPage: boolean) {
  const [trail, setTrail] = useState<string[] | null>(null);
  const open = trail !== null;
  const close = useCallback(() => setTrail(null), []);
  useEffect(() => {
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, [close]);
  // Once it closes, the screen underneath loads again what the sheet may have changed (a word added to its list).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) window.dispatchEvent(new Event(SHEET_CLOSED));
    wasOpen.current = open;
  }, [open]);
  /** A click on a dictionary link: into the sheet, unless the dictionary is the page you're on. */
  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = (e.target as HTMLElement).closest('a')?.getAttribute('href');
    if (!href) return;
    if (!opensInSheet(href) || (onPage && !open)) {
      // A link out of the sheet to the screen already underneath changes no address: close the sheet instead.
      if (open && href === (window.location.hash || '#/')) {
        e.preventDefault();
        close();
      }
      return;
    }
    e.preventDefault();
    setTrail((t) => [...(t ?? []), href]);
  };
  const place: Place = {
    replace: (hash) => setTrail((t) => (t ? [...t.slice(0, -1), hash] : t)),
    back: () => setTrail((t) => (t && t.length > 1 ? t.slice(0, -1) : null)),
  };
  return { trail, open, close, onClickCapture, place };
}

export function App() {
  const { parts, params, visit } = useHashRoute();
  // Old #/import links open Settings › Import; old #/add links open the dictionary.
  const [section, id, sub] = parts[0] === 'import' ? ['settings', 'import'] : parts[0] === 'add' ? ['dict'] : parts;
  const list = parts[0] === 'add' ? idParam(parts[1]) : listParam(params);

  let screen;
  switch (section) {
    case 'review':
      screen = <Review key={visit} then={thenParam(params.get('then'))} />;
      break;
    case 'study':
      screen = <Study key={visit} />;
      break;
    case 'words':
      screen = <Pages />;
      break;
    case 'pages':
      screen =
        id === 'new' ? <PagePicker key={sub} listId={sub ? Number(sub) : null} /> : id ? <PageView key={id} id={Number(id)} /> : <Pages />;
      break;
    case 'practise':
      screen = (
        <Practice
          key={id ?? ''}
          missed={id === 'missed' ? 'today' : id === 'lately' ? 'lately' : null}
          ids={(id ?? '')
            .split(',')
            .map(Number)
            .filter((n) => Number.isInteger(n) && n > 0)}
        />
      );
      break;
    case 'kanji-test':
      screen = <KanjiTest key={visit} testId={idParam(params.get('test'))} />;
      break;
    case 'pair-review':
      screen = <PairReview key={visit} />;
      break;
    case 'kanji-review':
      screen = <KanjiReview key={visit} then={thenParam(params.get('then'))} />;
      break;
    case 'kanji-courses':
      screen = !idParam(id) ? (
        <KanjiCourses key={visit} />
      ) : sub === 'link' ? (
        <LinkWords key={visit} courseId={Number(id)} listId={listParam(params)} />
      ) : (
        <KanjiCourse key={visit} id={Number(id)} />
      );
      break;
    case 'kanji-lessons':
      screen = !idParam(id) ? (
        <KanjiCourses key={visit} />
      ) : sub === 'batches' && idParam(parts[3]) ? (
        <KanjiBatch key={visit} lessonId={Number(id)} number={Number(parts[3])} />
      ) : (
        <KanjiLesson key={id} id={Number(id)} />
      );
      break;
    case 'pairs':
      screen = idParam(id) ? <PairEditor key={visit} id={Number(id)} setId={idParam(params.get('set'))} /> : <Pairs key={visit} />;
      break;
    case 'pair-sets':
      screen = !idParam(id) ? (
        <Pairs key={visit} />
      ) : sub === 'new' ? (
        <PairEditor key={visit} id={null} setId={Number(id)} />
      ) : sub === 'test' ? (
        <PairTest key={visit} setId={Number(id)} />
      ) : sub === 'groups' && idParam(parts[3]) ? (
        <PairGroup key={visit} setId={Number(id)} number={Number(parts[3])} />
      ) : (
        <PairSet key={visit} id={Number(id)} />
      );
      break;
    case 'listening':
      screen =
        id === 'go' ? (
          <ListeningSession key={visit} more={idParam(params.get('more')) ?? 0} trap={trapParam(params.get('trap'))} />
        ) : id === 'exam' ? (
          <ListeningExamRun key={visit} />
        ) : id === 'exams' && idParam(sub) ? (
          parts[3] === 'review' ? (
            <ListeningExamReview key={visit} id={Number(sub)} />
          ) : (
            <ListeningExamResults key={visit} id={Number(sub)} />
          )
        ) : (
          <Listening key={visit} />
        );
      break;
    case 'grammar':
      screen = id ? <GrammarPage key={id} id={id} /> : <GrammarMap key={visit} />;
      break;
    case 'reading':
      screen = idParam(id) ? <ReadingChapter key={visit} id={Number(id)} page={idParam(params.get('page'))} /> : <Reading key={visit} />;
      break;
    case 'lists':
      screen = id ? (
        <ListWords key={`${id}/${sub ?? ''}/${params.get('word') ?? ''}`} id={Number(id)} leeches={sub === 'leeches'} focus={idParam(params.get('word'))} />
      ) : (
        <Lists />
      );
      break;
    case 'dict':
    case 'kanji':
      screen = isDictRoute([section, id ?? '']) ? (
        dictScreen(section, id, params, visit, list)
      ) : (
        <AddMany key={visit} list={list} lessonId={idParam(params.get('lesson'))} />
      );
      break;
    case 'check':
      screen = <Triage />;
      break;
    case 'settings':
      screen = id === 'import' ? <Import key={visit} lessonId={idParam(params.get('lesson'))} /> : <Settings key={id} scrollTo={id} />;
      break;
    default:
      screen = <Home />;
  }

  // A kanji's page is the Study tab's; #/kanji alone is the dictionary's kanji search.
  const top = section === 'kanji' && !id ? 'dict' : (section ?? '');
  // On the grammar map's own screens, as on the dictionary's, its links move the page, not a sheet.
  const sheet = useDictSheet(isSheetRoute([section ?? '', id ?? '']) || section === 'grammar');
  const at = sheet.trail?.[sheet.trail.length - 1];
  const where = at ? readHash(at) : null;
  return (
    <div className="app" onClickCapture={sheet.onClickCapture}>
      <header className="topbar" inert={sheet.open}>
        <a href="#/" className="brand">
          <span lang="ja" className="brand__mark">
            栞
          </span>
          Shiori
        </a>
        <nav className="topbar__tools" aria-label="Tools">
          <a href="#/dict" className="icon-button" aria-current={top === 'dict' ? 'page' : undefined} aria-label="Dictionary" title="Dictionary">
            <SearchIcon />
          </a>
          <a href="#/settings" className="icon-button" aria-current={top === 'settings' ? 'page' : undefined} aria-label="Settings" title="Settings">
            <SettingsIcon />
          </a>
        </nav>
      </header>
      {/* Under the sheet, the screen takes no focus or keys (Tab can't reach a grade button). */}
      <main className="main" inert={sheet.open}>
        {screen}
      </main>
      <nav className="tabbar" aria-label="Main" inert={sheet.open}>
        {TABS.map((t) => {
          const here = (t.sections as readonly string[]).includes(top);
          return (
            <a key={t.href} href={t.href} className={`tabbar__item${here ? ' tabbar__item--active' : ''}`} aria-current={here ? 'page' : undefined}>
              {t.label}
            </a>
          );
        })}
      </nav>
      {where && (
        <DictSheet place={sheet.place} at={at!} onClose={sheet.close}>
          {dictScreen(where.parts[0], where.parts[1], where.params, sheet.trail!.length)}
        </DictSheet>
      )}
    </div>
  );
}
