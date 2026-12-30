// A first draft of a listening test from a practice video's captions
// (scripts/listening-draft.ts). YouTube's automatic Japanese captions mark
// each question well enough: the part (問題1), a bell ([ベル]) and its
// number (1番). Some videos' captions have no bells: there the pause before
// a question stands for one. The draft has each question's times and what was said; the
// times and text want a check by ear, and the answers come from the video
// (Shiori asks you once, the first time you answer).
//
// Node runs the script directly, so an import here names its file in full.

import type { ListeningPart, ListeningQuestionInput } from './listening.ts';

export interface CaptionLine {
  /** Seconds into the video. */
  at: number;
  text: string;
  /** When its last word starts, from WebVTT's word times, when it has them. */
  last?: number;
}

const BELL = /\[ベル\]/;
/** Captions without bells: this long a pause (in seconds) before a line stands for one. */
const PAUSE = 6;
/** A sound, not speech: [音楽], [拍手]. */
const SOUND = /^\[[^\]]*\]$/;

/** "00:01:47.320" or "1:47" in seconds. */
function seconds(stamp: string): number {
  return stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/**
 * Caption lines from a WebVTT file (YouTube's automatic captions repeat each
 * line in the next cue; the copies are dropped, but only those: a bell or an
 * answer's number said again a little later is a line of its own) or from
 * lines like "1:47 text".
 */
export function readCaptions(text: string): CaptionLine[] {
  const lines: CaptionLine[] = [];
  if (!text.trimStart().startsWith('WEBVTT')) {
    for (const raw of text.split(/\r?\n/)) {
      const m = raw.match(/^\s*(\d+(?::\d{2}){1,2}(?:\.\d+)?)\s+(.+)$/);
      if (m) lines.push({ at: seconds(m[1]), text: m[2].trim() });
    }
    return lines;
  }
  /** The rows of the last cue that had any, as the next cue repeats them. */
  let before: string[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const rows = block.split(/\r?\n/);
    const timing = rows.findIndex((r) => r.includes('-->'));
    if (timing < 0) continue;
    const at = seconds(rows[timing].split('-->')[0].trim());
    const cue: string[] = [];
    for (const row of rows.slice(timing + 1)) {
      const clean = row.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
      if (!clean) continue;
      cue.push(clean);
      if (before.includes(clean)) continue;
      const words = [...row.matchAll(/<(\d+:\d{2}:\d{2}\.\d+)>/g)].map((w) => seconds(w[1]));
      lines.push(words.length ? { at, text: clean, last: words[words.length - 1] } : { at, text: clean });
    }
    if (cue.length) before = cue;
  }
  return lines;
}

/** Roughly how long a line takes to say: a fifth of a second a character, and a little to finish. */
const sayingTime = (text: string) => text.replace(/\s/g, '').length * 0.2 + 0.8;

/** When a line has been said: a second after its last word starts, when the captions time words, else as long as it takes to say. */
const saidBy = (line: CaptionLine) => (line.last !== undefined ? line.last + 1 : line.at + sayingTime(line.text));

/**
 * Parts 3 and 4 say their answers aloud: "1", then the answer. Each starts a
 * line of its own ("1. 今何時?"). Speech recognition can glue an answer's
 * number to a number in it, when the number is a caption line of its own
 * ("18", then "時に来ます", is "1. 8時に来ます"); the answers come in order,
 * so such a line starting with the next answer's number is split there.
 * One glued inside a longer line ("18時に来ます") stays as it is.
 */
function markAnswers(texts: string[]): string[] {
  const out: string[] = [];
  let next = 1;
  for (let i = 0; i < texts.length; i++) {
    const alone = texts[i].match(new RegExp(`^${next}(\\d*)[、。.]?$`));
    const inline = texts[i].match(new RegExp(`^${next}[、。.]\\s*(\\D.*)$`));
    if (alone && i + 1 < texts.length) {
      out.push(`\n${next}. ${alone[1]}${texts[++i]}\n`);
      next++;
    } else if (inline) {
      out.push(`\n${next}. ${inline[1]}\n`);
      next++;
    } else out.push(texts[i]);
  }
  return out;
}

/** What was said, a sentence a line; in parts 3 and 4, each answer on its own line. */
function sentences(lines: readonly CaptionLine[], part: ListeningPart): string {
  // "…ですか?問題": the next part's header, cut by the recognizer.
  const texts = lines.map((l) => l.text.replace(BELL, '').replace(/問題\d*$/, '').trim());
  return (part >= 3 ? markAnswers(texts) : texts)
    .join('')
    .split(/(?<=[。？?！!])|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
}

const KANJI_DIGITS = '一二三四五六七八九';

/**
 * Lines as the draft reads them: full-width digits made plain (１番 is 1番),
 * a bell on its own line ("…です。[ベル]1番" is three lines), and 一番 to
 * 九番 at a line's start written as digits.
 */
function tidy(captions: readonly CaptionLine[]): CaptionLine[] {
  return captions.flatMap((line) => {
    const parts = line.text
      .normalize('NFKC')
      .split(/(\[ベル\])/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => ({ at: line.at, text: t.replace(new RegExp(`^([${KANJI_DIGITS}])番`), (_, k: string) => `${KANJI_DIGITS.indexOf(k) + 1}番`) }));
    // The word times belong to the line as a whole: kept when it isn't split.
    return parts.length === 1 && line.last !== undefined ? [{ ...parts[0], last: line.last }] : parts;
  });
}

/**
 * The questions of a test: each from its number to the last line said before
 * the next question or part, through the bells inside it (N4 rings one
 * between the question, the talk and the question asked again), so it ends
 * once the question has been asked again. Practice examples (例, 0) are
 * left out. Sounds ([音楽]) are passed over.
 * A number counts as a question only right after a bell (or, in captions
 * without bells, a pause) and next in its part (or the one after, so one
 * missed number doesn't lose the rest), so answer numbers (1, 2, 3 in parts
 * 3 and 4) aren't mistaken for one. Without bells, after a pause or "では始めます",
 * "番" alone or the next number alone is the next question.
 * `missing` lists the questions skipped that way ("2-3"), to find by ear.
 */
export function draftQuestions(raw: readonly CaptionLine[]): { questions: ListeningQuestionInput[]; missing: string[] } {
  const captions = tidy(raw);
  const bells = captions.some((l) => BELL.test(l.text));
  const questions: ListeningQuestionInput[] = [];
  const missing: string[] = [];
  let part = 0;
  let last = 0;
  let afterBell = false;
  let open: { part: ListeningPart; number: number; start: number; lines: CaptionLine[] } | null = null;

  const close = () => {
    if (!open) return;
    const said = open.lines.filter((l) => l.text.replace(BELL, '').trim() && !SOUND.test(l.text));
    const end = said[said.length - 1];
    if (end) {
      const options = open.part <= 2 ? 4 : 3;
      questions.push({ part: open.part, number: open.number, start: open.start, end: Math.round(saidBy(end) * 10) / 10, options, answer: null, transcript: sentences(said, open.part) });
    } else missing.push(`${open.part}-${open.number}`);
    open = null;
  };
  const newPart = (n: number) => {
    close();
    part = n;
    last = 0;
    afterBell = false;
  };

  for (let i = 0; i < captions.length; i++) {
    const line = captions[i];
    const header = line.text.match(/問題\s*([1-4])/);
    if (header && Number(header[1]) > part) {
      newPart(Number(header[1]));
      continue;
    }
    // A header cut in two: "…ですか?問題", then "2では…".
    const cut = line.text.endsWith('問題') && captions[i + 1]?.text.match(/^([1-4])/);
    if (cut && Number(cut[1]) > part) {
      open?.lines.push({ at: line.at, text: line.text.replace(/問題$/, '') });
      newPart(Number(cut[1]));
      i++;
      continue;
    }
    if (BELL.test(line.text)) {
      afterBell = true;
      continue;
    }
    if (SOUND.test(line.text)) continue;
    if (!bells && i > 0 && line.at - saidBy(captions[i - 1]) >= PAUSE) afterBell = true;
    // Without bells, "では始めます" (now we begin) leads to a part's first question.
    if (!bells && /では始めます。?$/.test(line.text)) {
      afterBell = true;
      continue;
    }
    // "3番。あそこに…", "1番", or "3" on one line and "番…" on the next.
    // Not "1番いいものは…" (the best one is…), said after each practice question.
    let m = line.text.match(/^(\d+)\s*番(?!いい)[。、]?\s*(.*)$/);
    let rest: string | null = m ? m[2] : null;
    if (!m && /^\d+$/.test(line.text) && captions[i + 1]?.text.startsWith('番')) {
      m = [line.text, line.text];
      rest = captions[i + 1].text.replace(/^番[。、]?\s*/, '');
      i++;
    }
    if (!m && !bells && afterBell && part >= 1) {
      // Without bells, after a pause: "番" with its number not heard, or the number without its 番.
      if (line.text.startsWith('番')) {
        m = [line.text, String(last + 1)];
        rest = line.text.replace(/^番[。、]?\s*/, '');
      } else if (line.text === String(last + 1)) m = [line.text, line.text];
    }
    const n = m ? Number(m[1]) : 0;
    if (m && afterBell && part >= 1 && (n === last + 1 || n === last + 2)) {
      close();
      if (n === last + 2) missing.push(`${part}-${last + 1}`);
      last = n;
      open = { part: part as ListeningPart, number: n, start: line.at, lines: rest ? [{ at: line.at, text: rest }] : [] };
      afterBell = false;
      continue;
    }
    // A number after a bell that isn't the next question's: a number misheard, not said in the question.
    if (afterBell && /^\d+$/.test(line.text)) continue;
    afterBell = false;
    open?.lines.push(line);
  }
  close();
  return { questions, missing };
}
