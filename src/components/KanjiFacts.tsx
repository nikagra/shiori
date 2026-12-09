import { SpeakButton } from './ui';
import { dictHref, kanjiHref } from '../nav';
import { gradeLabel, kunReading, kunWord, radicalChar, type KanjiEntry } from '../../shared/kanjiEntry';

/** Readings, strokes, radical, parts and how common it is, as on jisho. */
export function KanjiFacts({
  kanji,
  partPages,
  used,
  linked = true,
}: {
  kanji: KanjiEntry;
  partPages: readonly string[];
  /** Readings your words use: these stand out, the rest are quieter (a batch introduction). */
  used?: readonly string[];
  /** False where leaving would lose something (a batch in progress): no links. */
  linked?: boolean;
}) {
  const mark = (r: string) => (used ? ` kanji-facts__reading--${used.includes(r) ? 'used' : 'other'}` : '');
  const radical = radicalChar(kanji.radical);
  const grade = gradeLabel(kanji.grade);
  // The radical is always a kanji of its own (木, 夕); a part only when it has a page (日 does, ⺌ doesn't).
  const char = (c: string, page: boolean) =>
    linked && page && c !== kanji.literal ? (
      <a key={c} href={kanjiHref(c)} lang="ja">
        {c}
      </a>
    ) : (
      <span key={c} lang="ja">
        {c}
      </span>
    );
  return (
    <section className="kanji-facts stack stack--tight" aria-label="Readings and parts">
      {kanji.kun.length > 0 && (
        <p className="kanji-facts__readings" data-testid="kanji-kun">
          <span className="kanji-facts__label">Kun</span>
          {kanji.kun.map((k) => (
            <span key={k} className={`kanji-facts__reading${mark(k)}`}>
              {linked ? (
                <a href={dictHref({ q: kunWord(kanji.literal, k) })} lang="ja">
                  {k}
                </a>
              ) : (
                <span lang="ja">{k}</span>
              )}
              <SpeakButton text={kunReading(k)} label={`Play ${kunReading(k)}`} />
            </span>
          ))}
        </p>
      )}
      {kanji.on.length > 0 && (
        <p className="kanji-facts__readings" data-testid="kanji-on">
          <span className="kanji-facts__label">On</span>
          {kanji.on.map((k) => (
            <span key={k} className={`kanji-facts__reading${mark(k)}`}>
              <span lang="ja">{k}</span>
              <SpeakButton text={k} label={`Play ${k}`} />
            </span>
          ))}
        </p>
      )}
      <p className="small">
        <strong>{kanji.strokes}</strong> strokes
        {radical && (
          <>
            {' · '}radical {char(radical, true)} <span className="muted">(no. {kanji.radical})</span>
          </>
        )}
      </p>
      {kanji.parts && kanji.parts.length > 0 && (
        <p className="small kanji-facts__parts" data-testid="kanji-parts">
          Parts: {kanji.parts.map((p) => char(p, partPages.includes(p)))}
        </p>
      )}
      {(grade || kanji.freq) && (
        <p className="small muted">
          {grade}
          {grade && kanji.freq && ' · '}
          {kanji.freq && `${kanji.freq} of the 2,500 kanji most used in newspapers`}
        </p>
      )}
    </section>
  );
}
