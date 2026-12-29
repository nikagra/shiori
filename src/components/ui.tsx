import { Fragment, useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { bind, unbind } from 'wanakana';
import { shortPos, writtenForm, type Word } from '../api';
import { checkReading } from '../../shared/kana';
import { furigana as furiganaSegments, hiddenKanji, isKanjiCharacter, rubyText, type Segment } from '../../shared/furigana';
import { useFurigana } from '../furigana';
import { speak } from '../speech';
import { sheetIsOpen } from './DictSheet';
import { kanjiHref } from '../nav';

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "26 Oct", in the device's language. */
export const shortDate = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function SpeakButton({ text, label = 'Play audio' }: { text: string; label?: string }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={() => speak(text)}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
        <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * The word as it is written. Before the answer: furigana over kanji you don't
 * know yet, and, when given onHint, a button to peek at the rest. After: the
 * full reading above.
 */
export function JapaneseWord({
  word,
  showReading,
  size = 'large',
  onHint,
}: {
  word: Pick<Word, 'id' | 'kanji' | 'kana'> & Partial<Pick<Word, 'furigana'>>;
  showReading: boolean;
  size?: 'large' | 'small';
  /** Called once a peek is saved, with the kanji that moved to "still learning". */
  onHint?: (movedToLearning: string) => void;
}) {
  const written = writtenForm(word);
  const hasReading = word.kanji !== null;
  const furigana = useFurigana();
  const [peeked, setPeeked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = word.kanji ? hiddenKanji(word.kanji, word.kana, furigana.known, word.furigana) : '';
  useEffect(() => {
    setPeeked(false);
    setError(null);
  }, [word.id]);
  const canPeek = Boolean(onHint) && !showReading && !peeked && hidden !== '';

  const peek = () => {
    if (!canPeek) return;
    setPeeked(true);
    furigana.hint(word.id, hidden).then(
      (moved) => onHint?.(moved),
      (e: Error) => setError(e.message),
    );
  };
  useKeys({ f: peek }, canPeek);

  return (
    <div className={`jp-word jp-word--${size}`} lang="ja">
      <div className="jp-word__reading" aria-hidden={!showReading || !hasReading}>
        {showReading && hasReading ? word.kana : ' '}
      </div>
      <div className="jp-word__written" data-written={written}>
        {showReading ? written : <Written word={word} all={peeked} />}
      </div>
      {canPeek && (
        <button type="button" className="link-button" lang="en" onClick={peek} title="Shortcut: F">
          Show furigana
        </button>
      )}
      {error && (
        <p className="error" lang="en">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The written form, with furigana over kanji you don't know yet, or over
 * every kanji with `all`. With `kanjiLinks`, each kanji is a link to its
 * kanji page.
 */
export function Written({
  word,
  all = false,
  kanjiLinks = false,
}: {
  word: Pick<Word, 'kanji' | 'kana'> & Partial<Pick<Word, 'furigana'>>;
  all?: boolean;
  kanjiLinks?: boolean;
}) {
  const { known } = useFurigana();
  if (word.kanji === null) return <>{word.kana}</>;
  const text = (t: string) => (kanjiLinks ? <KanjiLinks text={t} /> : t);
  return <Segments segments={furiganaSegments(word.kanji, word.kana, all ? NO_KANJI : known, word.furigana)} text={text} />;
}

/**
 * Free text such as a test sentence, with furigana from readings written in
 * brackets (授業[じゅぎょう]) over kanji you don't know yet.
 */
export function RubyText({ text }: { text: string }) {
  const { known } = useFurigana();
  return <Segments segments={rubyText(text, known)} />;
}

function Segments({ segments, text = (t) => t }: { segments: Segment[]; text?: (t: string) => ReactNode }) {
  return (
    <>
      {segments.map((s, i) =>
        s.ruby ? (
          <ruby key={i}>
            {text(s.text)}
            <rt>{s.ruby}</rt>
          </ruby>
        ) : (
          <Fragment key={i}>{text(s.text)}</Fragment>
        ),
      )}
    </>
  );
}

/** Text with each kanji a link to its kanji page. */
function KanjiLinks({ text }: { text: string }) {
  return (
    <>
      {[...text].map((ch, i) =>
        isKanjiCharacter(ch) ? (
          <a key={i} href={kanjiHref(ch)} className="kanji-link">
            {ch}
          </a>
        ) : (
          ch
        ),
      )}
    </>
  );
}

const NO_KANJI = new Set<string>();

export function Meaning({ word, onEdit }: { word: Word; onEdit?: (meaning: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(word.coreMeaning);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDraft(word.coreMeaning), [word.coreMeaning]);

  return (
    <div className="meaning">
      {editing ? (
        <form
          className="meaning__edit"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await onEdit?.(draft);
              setEditing(false);
              setError(null);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <input aria-label="Core meaning" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <button type="submit" className="button button--small">
            Save
          </button>
          {error && <p className="error">{error}</p>}
        </form>
      ) : (
        <p className="meaning__core">
          {word.coreMeaning}
          {onEdit && (
            <button type="button" className="link-button" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
        </p>
      )}
      {word.pos && <p className="meaning__pos">{shortPos(word.pos)}</p>}
      <Hook word={word} />
      {word.senses.length > 1 && (
        <details className="meaning__all">
          <summary>All meanings ({word.senses.length})</summary>
          <ol>
            {word.senses.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/** Your own memory hook for a word, shown with its answer. */
export function Hook({ word }: { word: Pick<Word, 'hook'> }) {
  if (!word.hook) return null;
  return (
    <p className="meaning__hook" data-testid="hook">
      <span className="meaning__hook-label">Your hook:</span> {word.hook}
    </p>
  );
}

/**
 * Kana answer box. Romaji typed on a laptop turns into hiragana as you type;
 * on the iPhone the Japanese keyboard works as is.
 */
export function KanaInput({
  onSubmit,
  disabled,
  label = 'Answer in kana',
  placeholder = 'type the reading (romaji works)',
}: {
  onSubmit: (value: string) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    bind(el, { IMEMode: true });
    el.focus();
    return () => unbind(el);
  }, []);
  return (
    <form
      className="kana-input"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(ref.current?.value ?? '');
      }}
    >
      <input
        ref={ref}
        lang="ja"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        disabled={disabled}
      />
      <button type="submit" className="button" disabled={disabled}>
        Check
      </button>
    </form>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Progress">
      <div className="progress__bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'error' | 'success'; children: ReactNode }) {
  return <div className={`notice notice--${kind}`}>{children}</div>;
}

/**
 * "Saving…" once an answer has been on its way for half a second, so a slow
 * save doesn't look like a frozen app; a failed one says so and can be sent
 * again.
 */
export function SaveStatus({ sending, error }: { sending: boolean; error: string | null }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!sending) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(timer);
  }, [sending]);
  if (sending && slow)
    return (
      <p className="muted small grade-hint" role="status" data-testid="saving">
        Saving…
      </p>
    );
  if (!sending && error)
    return (
      <Notice kind="error">
        <p data-testid="save-error">Couldn't save this answer: {error}. Your answer is still here: tap again to send it.</p>
      </Notice>
    );
  return null;
}

/** Keyboard shortcuts for desktop: active only while mounted. */
export function useKeys(handlers: Record<string, () => void>, active = true) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      // A focused button takes Enter and Space itself (the arrow beside Continue, its menu).
      if (target?.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // The dictionary sheet is over this screen: its keys aren't this screen's.
      if (sheetIsOpen()) return;
      const h = ref.current[e.key === ' ' ? 'Space' : e.key];
      if (h) {
        e.preventDefault();
        h();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

/**
 * After a miss: type the word once while looking at it, then it comes back
 * after `back` others. Shared by the page drill, review and kanji review,
 * which gives its own boxes (`children`) for a kanji's readings.
 */
export function TypeItOnce({
  word,
  back,
  where = '',
  unit = ['other card', 'other cards'],
  inputKey,
  copied,
  onMiss,
  onDone,
  children,
}: {
  word: Pick<Word, 'kanji' | 'kana'>;
  back: number;
  /** Where to look, e.g. " in its spot" on the page. */
  where?: string;
  /** What comes between it and its return: other cards, or other kanji in kanji review. */
  unit?: [string, string];
  inputKey: string;
  /** What was typed last, when it wasn't the word. */
  copied: string | null;
  onMiss: (typed: string) => void;
  onDone: () => void;
  /** Its own input in place of one kana box; it checks the answer itself. */
  children?: ReactNode;
}) {
  return (
    <section className="stack stack--tight" aria-label="Type it once">
      <p className="small" data-testid="encode-prompt">
        Type <span lang="ja">{word.kana}</span> once while you look at it{where}. <ComesBack back={back} unit={unit} />
      </p>
      {children ?? (
        <KanaInput
          key={inputKey}
          label="Type the word"
          placeholder="type it while you look (romaji works)"
          onSubmit={(value) => (checkReading(value, word).correct ? onDone() : onMiss(value))}
        />
      )}
      {copied !== null && (
        <p className="result result--wrong" data-testid="copy-result">
          Not quite: you typed “{copied || '—'}”. Type <span lang="ja">{word.kana}</span>.
        </p>
      )}
    </section>
  );
}

/** When a missed card comes back: after `back` others, or next. */
export function ComesBack({ back, unit = ['other card', 'other cards'] }: { back: number; unit?: [string, string] }) {
  return <>{back > 0 ? `It comes back after ${plural(back, ...unit)}.` : 'Then it comes back.'}</>;
}

/**
 * The end of a screen, below a line: where deleting it (or what it holds)
 * lives, apart from the buttons you use every day.
 */
export function DangerZone({ error, children }: { error?: string | null; children: ReactNode }) {
  return (
    <div className="danger-zone stack stack--tight" data-testid="danger-zone">
      {error && <Notice kind="error">{error}</Notice>}
      {children}
    </div>
  );
}

/** A delete: asks `confirm` first (left out: no question), then runs `onConfirm`. */
export function DangerButton({ children, confirm, disabled, onConfirm }: { children: ReactNode; confirm?: string; disabled?: boolean; onConfirm: () => void }) {
  return (
    <button
      type="button"
      className="button button--small button--danger"
      disabled={disabled}
      onClick={() => {
        if (confirm === undefined || window.confirm(confirm)) onConfirm();
      }}
    >
      {children}
    </button>
  );
}

/**
 * The way back up, at the top left of a screen, always "‹ where it goes":
 * a link to the screen above, or (with `onClick`) a step back (in history,
 * or in the dictionary sheet's trail).
 */
export function BackLink({ href, onClick, testId, children }: { href?: string; onClick?: () => void; testId?: string; children: ReactNode }) {
  if (onClick)
    return (
      <button type="button" className="link-button link-button--back" onClick={onClick} data-testid={testId}>
        ‹ {children}
      </button>
    );
  return (
    <a href={href} className="link-button link-button--back" data-testid={testId}>
      ‹ {children}
    </a>
  );
}

/**
 * After the iPhone's file picker closes, the tab bar can stay where the
 * picker's top was, over the page (Mikita, 30 Dec, on the Listening tab):
 * a one-pixel scroll and back puts fixed bars back at the screen's bottom,
 * once the picker has slid away.
 */
const SHEET_GONE_MS = 400;
function settleFixedBars() {
  setTimeout(() => {
    window.scrollBy(0, 1);
    window.scrollBy(0, -1);
  }, SHEET_GONE_MS);
}

/** A file input that puts the tab bar back once its picker closes, whether a file was chosen or not. */
export function FileInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    input?.addEventListener('cancel', settleFixedBars);
    return () => input?.removeEventListener('cancel', settleFixedBars);
  }, []);
  return (
    <input
      {...props}
      ref={ref}
      type="file"
      onChange={(e) => {
        settleFixedBars();
        props.onChange?.(e);
      }}
    />
  );
}
