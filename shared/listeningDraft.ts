// A first draft of a listening test from a practice video's captions
// (scripts/listening-draft.ts). YouTube's automatic Japanese captions mark
// each question well enough: the part (問題1), a bell ([ベル]) and its
// number (1番). The draft has each question's times and what was said; the
// times and text want a check by ear, and the answers come from the video
// (Shiori asks you once, the first time you answer).
//
// Node runs the script directly, so an import here names its file in full.

import type { ListeningPart, ListeningQuestionInput } from './listening.ts';

export interface CaptionLine {
  /** Seconds into the video. */
  at: number;
  text: string;
}

const BELL = /\[ベル\]/;

/** "00:01:47.320" or "1:47" in seconds. */
function seconds(stamp: string): number {
  return stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/**
 * Caption lines from a WebVTT file (YouTube's automatic captions repeat each
 * line in the next cue; the copies are dropped) or from lines like "1:47 text".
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
  const recent: string[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const rows = block.split(/\r?\n/);
    const timing = rows.findIndex((r) => r.includes('-->'));
    if (timing < 0) continue;
    const at = seconds(rows[timing].split('-->')[0].trim());
    for (const row of rows.slice(timing + 1)) {
      const clean = row.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
      if (!clean || recent.includes(clean)) continue;
      lines.push({ at, text: clean });
      recent.push(clean);
      if (recent.length > 3) recent.shift();
    }
  }
  return lines;
}

/** Roughly how long a line takes to say: a fifth of a second a character, and a little to finish. */
const sayingTime = (text: string) => text.replace(/\s/g, '').length * 0.2 + 0.8;

/**
 * Parts 3 and 4 say their answers aloud: "1", then the answer. Each starts a
 * line of its own ("1. 今何時?"). Speech recognition can glue an answer's
 * number to a number in it ("18時に来ます" is "1", "8時に来ます"), and the
 * answers come in order, so a line starting with the next answer's number
 * is split there.
 */
function markAnswers(texts: string[]): string[] {
  const out: string[] = [];
  let next = 1;
  for (let i = 0; i < texts.length; i++) {
    const m = texts[i].match(new RegExp(`^${next}(\\d*)[、。.]?$`));
    if (m && i + 1 < texts.length) {
      out.push(`\n${next}. ${m[1]}${texts[++i]}\n`);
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

/**
 * The questions of a test: each from its number to the last line said before
 * the next bell, part or question. Practice examples (例, 0) are left out.
 * A number counts as a question only right after a bell and next in its
 * part, so answer numbers (1, 2, 3 in parts 3 and 4) aren't mistaken for one.
 */
export function draftQuestions(captions: readonly CaptionLine[]): ListeningQuestionInput[] {
  const questions: ListeningQuestionInput[] = [];
  let part = 0;
  let afterBell = false;
  let open: { part: ListeningPart; number: number; start: number; lines: CaptionLine[] } | null = null;

  const close = () => {
    if (!open) return;
    const said = open.lines.filter((l) => l.text.replace(BELL, '').trim());
    const last = said[said.length - 1];
    if (last) {
      const options = open.part <= 2 ? 4 : 3;
      questions.push({ part: open.part, number: open.number, start: open.start, end: Math.round((last.at + sayingTime(last.text)) * 10) / 10, options, answer: null, transcript: sentences(said, open.part) });
    }
    open = null;
  };

  for (let i = 0; i < captions.length; i++) {
    const line = captions[i];
    const header = line.text.match(/問題\s*([1-4１-４])/);
    if (header) {
      const n = Number(header[1].normalize('NFKC'));
      if (n > part) {
        close();
        part = n;
        afterBell = false;
        continue;
      }
    }
    if (BELL.test(line.text)) {
      close();
      afterBell = true;
      continue;
    }
    // "3番。あそこに…", "1番", or "3" on one line and "番…" on the next.
    let m = line.text.match(/^(\d+)\s*番[。、]?\s*(.*)$/);
    let rest: string | null = m ? m[2] : null;
    if (!m && /^\d+$/.test(line.text) && captions[i + 1]?.text.startsWith('番')) {
      m = [line.text, line.text];
      rest = captions[i + 1].text.replace(/^番[。、]?\s*/, '');
      i++;
    }
    const expected = questions.filter((q) => q.part === part).length + 1;
    if (m && afterBell && part >= 1 && Number(m[1]) === expected) {
      close();
      open = { part: part as ListeningPart, number: expected, start: line.at, lines: rest ? [{ at: line.at, text: rest }] : [] };
      afterBell = false;
      continue;
    }
    afterBell = false;
    open?.lines.push(line);
  }
  close();
  return questions;
}
