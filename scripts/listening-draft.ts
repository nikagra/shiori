// Makes a first draft of a listening test file from a practice video's captions:
//   npm run listening:draft -- captions.ja.vtt --level N5 --video TaXw3mCphMo --title "N5 practice 1" > n5-1.json
// The captions are YouTube's automatic Japanese ones (yt-dlp --write-auto-subs
// --sub-langs ja --skip-download), or lines like "1:47 text". Check the times
// and text by ear, then add the file on Shiori's Listening tab.
// See "Listening" in docs/DESIGN.md.
import { readFileSync } from 'node:fs';
import { checkListeningTest, type ListeningTestInput } from '../shared/listening.ts';
import { draftQuestions, readCaptions } from '../shared/listeningDraft.ts';

const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args.splice(at, 2)[1] : undefined;
};
const level = option('level');
const video = option('video');
const title = option('title');
const [file, ...rest] = args;
if (!file || rest.length || !level || !video || !title) {
  console.error('usage: npm run listening:draft -- <captions.vtt> --level N5 --video <id or address> --title "<title>" > test.json');
  process.exit(2);
}
const { questions, missing } = draftQuestions(readCaptions(readFileSync(file, 'utf8')));
const draft: ListeningTestInput = { level: level as ListeningTestInput['level'], title, videoId: video, questions };
const { test, problems } = checkListeningTest(draft);
if (!test) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
const parts = [1, 2, 3, 4].map((p) => questions.filter((q) => q.part === p).length);
console.error(`${questions.length} questions (parts 1-4: ${parts.join(', ')}). Answers are left out: Shiori asks for each the first time.`);
if (missing.length) console.error(`Not found, add by hand: ${missing.join(', ')} (part-number).`);
process.stdout.write(`${JSON.stringify(test, null, 2)}\n`);
