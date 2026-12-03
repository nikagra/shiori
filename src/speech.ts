// Japanese text-to-speech with the device's built-in voices (free, no network).
// iPhone and Mac ship Japanese voices; the reading (kana) is spoken because
// kanji alone can be read more than one way.

// macOS lists novelty voices (Eddy, Grandma, Rocko…) as Japanese too; these
// are the natural ones, best first.
const PREFERRED = ['Kyoko', 'Otoya', 'O-Ren', 'Hattori', 'Google 日本語'];

function japaneseVoice(): SpeechSynthesisVoice | undefined {
  if (!('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').startsWith('ja'));
  for (const name of PREFERRED) {
    const v = voices.find((x) => x.name.startsWith(name));
    if (v) return v;
  }
  return voices.find((v) => v.localService) ?? voices[0];
}

export function canSpeak(): boolean {
  return 'speechSynthesis' in window;
}

export function hasJapaneseVoice(): boolean {
  return japaneseVoice() !== undefined;
}

/**
 * How long a word may wait in the browser's queue. A browser can hold speech
 * while its tab is in the background (or its voice is still loading) and then
 * play everything at once: the words of a whole review, over each other, when
 * you come back to the tab (Mikita, 3 Dec). A word that waited longer is dropped.
 */
export const STALE_MS = 2000;

/** Stops what's being said and drops anything waiting. */
export function stopSpeaking(): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) synth.cancel();
}

// A hidden tab says nothing, now or later.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopSpeaking();
  });
  window.addEventListener('pagehide', stopSpeaking);
}

/** Call from a tap or key press: iOS only lets a page start speech from one. */
export function speak(text: string): void {
  if (!canSpeak() || document.visibilityState === 'hidden') return;
  const synth = window.speechSynthesis;
  const u = new SpeechSynthesisUtterance(text);
  const queued = Date.now();
  u.onstart = () => {
    if (Date.now() - queued > STALE_MS) synth.cancel();
  };
  u.lang = 'ja-JP';
  // Voices can load late on iOS; with none chosen, lang alone picks one.
  const voice = japaneseVoice();
  if (voice) u.voice = voice;
  u.rate = 0.9;
  // Safari on iOS can drop an utterance queued right after cancel(), so only
  // cancel when something is actually playing, and wake a stuck queue.
  if (synth.speaking || synth.pending) synth.cancel();
  synth.resume();
  synth.speak(u);
}
