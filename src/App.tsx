import { useEffect, useState } from 'react';
import { Home } from './screens/Home';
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
import { fromParam, idParam, listParam, readHash } from './nav';
import { Practice } from './screens/Practice';
import { KanjiTest } from './screens/KanjiTest';
import { KanjiPage } from './screens/KanjiPage';
import { KanjiCourse, KanjiCourses, LinkWords } from './screens/KanjiCourses';
import { KanjiLesson } from './screens/KanjiLesson';
import { KanjiBatch } from './screens/KanjiBatch';
import { KanjiReview } from './screens/KanjiReview';
import { stopSpeaking } from './speech';

// Hash routes: #/ (Today), #/review (#/review?then=kanji goes on to kanji after), #/words (the Words tab; #/pages the same), #/pages, #/pages/3, #/pages/new (pick the words; #/pages/new/2 from list 2), #/lists, #/lists/2 (its words; #/lists/2/leeches its leeches), #/check, #/settings,
// #/practise (pick learned pages to practise; #/practise/3,5 practises those pages; #/practise/missed today's review misses),
// #/settings/backup, #/settings/grading (scrolled to that section), #/settings/import,
// #/dict?q=食べた&list=2 (the dictionary: what you searched for, the list to add to), #/dict/1358280 (an entry, with the same ?q and ?list),
// #/dict/many?list=2&lesson=5 (add many words at once, to a list or into a kanji lesson),
// #/kanji/構 (a kanji's page), #/kanji-test (kanji test practice), #/kanji-review (today's kanji, each side due), #/kanji-courses (kanji courses; #/kanji-courses/1 one course,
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
 * The bottom bar: one tab per kind of practice, each with its learning and
 * practice (Mikita, 17 Dec 2026: words and kanji side by side, verb pairs to
 * come; the daily review of all of them on Today). Lists sit under Words; the
 * dictionary and settings are in the top bar. `sections` are the screens each
 * tab holds, so it shows as the one you are in.
 */
const TABS = [
  { href: '#/', label: 'Today', sections: ['', 'review', 'kanji-review', 'check'] },
  { href: '#/words', label: 'Words', sections: ['words', 'pages', 'practise', 'lists'] },
  { href: '#/kanji-courses', label: 'Kanji', sections: ['kanji-courses', 'kanji-lessons', 'kanji-test', 'kanji'] },
] as const;

const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </svg>
);

/** A cog with six square teeth, so it doesn't read as a sun (Mikita, 18 Dec). */
const SettingsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export function App() {
  const { parts, params, visit } = useHashRoute();
  // Old #/import links open Settings › Import; old #/add links open the dictionary.
  const [section, id, sub] = parts[0] === 'import' ? ['settings', 'import'] : parts[0] === 'add' ? ['dict'] : parts;
  const list = parts[0] === 'add' ? idParam(parts[1]) : listParam(params);

  let screen;
  switch (section) {
    case 'review':
      screen = <Review key={visit} thenKanji={params.get('then') === 'kanji'} />;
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
          missed={id === 'missed'}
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
    case 'kanji-review':
      screen = <KanjiReview key={visit} />;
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
    case 'lists':
      screen = id ? (
        <ListWords key={`${id}/${sub ?? ''}/${params.get('word') ?? ''}`} id={Number(id)} leeches={sub === 'leeches'} focus={idParam(params.get('word'))} />
      ) : (
        <Lists />
      );
      break;
    case 'dict': {
      const q = params.get('q') ?? '';
      screen =
        id === 'many' ? (
          <AddMany key={visit} list={list} lessonId={idParam(params.get('lesson'))} />
        ) : id ? <DictEntryPage key={id} seq={Number(id)} ctx={{ q, list, from: fromParam(params) }} /> : <Dictionary key={visit} q={q} list={list} />;
      break;
    }
    case 'kanji':
      screen = id ? <KanjiPage key={id} literal={id} /> : <Dictionary key={visit} q="#kanji" list={null} />;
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

  const top = section ?? '';
  return (
    <div className="app">
      <header className="topbar">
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
      <main className="main">{screen}</main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => {
          const here = (t.sections as readonly string[]).includes(top);
          return (
            <a key={t.href} href={t.href} className={`tabbar__item${here ? ' tabbar__item--active' : ''}`} aria-current={here ? 'page' : undefined}>
              {t.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
