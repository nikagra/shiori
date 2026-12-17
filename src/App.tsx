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

// Hash routes: #/, #/review, #/pages, #/pages/3, #/pages/new (pick the words; #/pages/new/2 from list 2), #/lists, #/lists/2 (its words; #/lists/2/leeches its leeches), #/check, #/settings,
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

const NAV = [
  { href: '#/', label: 'Home', match: '' },
  { href: '#/review', label: 'Review', match: 'review' },
  { href: '#/pages', label: 'Pages', match: 'pages' },
  { href: '#/lists', label: 'Lists', match: 'lists' },
  { href: '#/dict', label: 'Dictionary', match: 'dict' },
  { href: '#/settings', label: 'Settings', match: 'settings' },
];

export function App() {
  const { parts, params, visit } = useHashRoute();
  // Old #/import links open Settings › Import; old #/add links open the dictionary.
  const [section, id, sub] = parts[0] === 'import' ? ['settings', 'import'] : parts[0] === 'add' ? ['dict'] : parts;
  const list = parts[0] === 'add' ? idParam(parts[1]) : listParam(params);

  let screen;
  switch (section) {
    case 'review':
      screen = <Review />;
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

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand">
          <span lang="ja" className="brand__mark">
            栞
          </span>
          Shiori
        </a>
      </header>
      <main className="main">{screen}</main>
      <nav className="tabbar" aria-label="Main">
        {NAV.map((n) => (
          <a key={n.href} href={n.href} className={`tabbar__item${(section === 'practise' || section === 'kanji-test' || section === 'kanji-courses' || section === 'kanji-lessons' ? 'pages' : section === 'kanji' ? 'dict' : (section ?? '')) === n.match ? ' tabbar__item--active' : ''}`}>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
