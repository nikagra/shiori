import { useEffect, useState, type ReactNode } from 'react';
import { api, writtenForm, type ListWord, type Word, type WordPart } from '../api';
import { MAX_HOOK } from '../../shared/study';
import { Notice } from './ui';
import { entryHref } from '../nav';
import { KanjiStrip } from './KanjiStrip';

// A memory hook and the word's parts, where a word is hard: on a page you're
// about to learn, and after a miss in review (the dictionary's entry page
// shows the parts too). Mikita's words that stick all
// had a sound-alike story (ほる and a HOLE); the ones that faded had none,
// or were long compounds not seen as parts (30 Oct).

type HookWord = Pick<Word, 'id' | 'kanji' | 'kana' | 'hook'> & Partial<Pick<Word, 'leechAt'>>;

/**
 * The dictionary words a compound is made of: nothing for a short or plain
 * word. With `linkTo`, each part links to its entry (#/dict/<seq>).
 */
export function WordParts({ word, linkTo }: { word: Pick<Word, 'kanji'>; linkTo?: (seq: number) => string }) {
  const [parts, setParts] = useState<WordPart[]>([]);
  useEffect(() => {
    setParts([]);
    if (!word.kanji || [...word.kanji].length < 2) return;
    let live = true;
    // Only a help: when the lookup fails, there are just no parts.
    api.wordParts(word.kanji).then(
      (p) => live && setParts(p),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [word.kanji]);
  if (parts.length === 0) return null;
  return (
    <p className="word-parts small" data-testid="word-parts">
      <span className="muted">Parts: </span>
      {parts.map((p, i) => (
        <span key={i} className="word-parts__part">
          {i > 0 && <span className="muted"> + </span>}
          {linkTo && p.seq !== undefined ? (
            <a href={linkTo(p.seq)} lang="ja">
              {p.text}
            </a>
          ) : (
            <span lang="ja">{p.text}</span>
          )}
          {p.gloss && (
            <>
              {' '}
              <span className="muted" lang="ja">
                {p.base ? `${p.base}, ` : ''}
                {p.reading}
              </span>{' '}
              “{p.gloss}”
            </>
          )}
        </span>
      ))}
    </p>
  );
}

export function HookEditor({
  word,
  onSaved,
  onDraft,
  partsLinked = true,
}: {
  word: HookWord;
  onSaved: (word: ListWord) => void;
  /** Each change to the text, saved or not. */
  onDraft?: (text: string) => void;
  /** Whether the word's parts and kanji open their pages: not in the middle of a review, which a tap would leave. A hook you haven't saved turns the links off too, so a tap doesn't lose it. */
  partsLinked?: boolean;
}) {
  const [changed, setChanged] = useState(false);
  const linked = partsLinked && !changed;
  return (
    <div className="stack stack--tight" data-testid="hook-editor">
      <WordParts word={word} linkTo={linked ? (seq) => entryHref(seq) : undefined} />
      <KanjiStrip text={word.kanji} reading={word} linked={linked} />
      <HookField
        label={
          <>
            Memory hook for <span lang="ja">{writtenForm(word)}</span>
          </>
        }
        hook={word.hook}
        placeholder="A story with a word it sounds like: ほる, dig a HOLE"
        onDraft={(text) => {
          setChanged(text.trim() !== (word.hook ?? ''));
          onDraft?.(text);
        }}
        save={async (hook) => {
          const updated = await api.updateWord(word.id, { hook });
          onSaved(updated);
          setChanged(false);
          // A leech with a new hook is back in review.
          return word.leechAt && !updated.leechAt ? 'Saved. It is back in review, and the hook shows with the answer.' : 'Saved: it shows with the answer.';
        }}
      />
    </div>
  );
}

/**
 * A memory hook's text box and Save button, for a word or a kanji. `save`
 * gets the trimmed text (null when blank) and returns what to say once saved.
 */
export function HookField({
  label,
  hook,
  placeholder,
  save,
  onDraft,
}: {
  label: ReactNode;
  /** The hook as saved. */
  hook: string | null;
  placeholder: string;
  save: (hook: string | null) => Promise<string>;
  onDraft?: (text: string) => void;
}) {
  const [text, setText] = useState(hook ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const changed = text.trim() !== (hook ?? '');

  const onSave = async () => {
    setBusy(true);
    setError(null);
    try {
      setSaved(await save(text.trim() || null));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="stack stack--tight">
      <label className="field">
        <span>{label}</span>
        <textarea
          rows={2}
          maxLength={MAX_HOOK}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onDraft?.(e.target.value);
            setSaved(null);
          }}
          placeholder={placeholder}
        />
      </label>
      <div className="row">
        <button type="button" className="button button--small" disabled={busy || !changed} onClick={onSave}>
          {busy ? 'Saving…' : 'Save hook'}
        </button>
        {saved && !changed && (
          <span className="muted small" role="status">
            {saved}
          </span>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}
