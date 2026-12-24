import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

// A YouTube video that plays a stretch of itself (start to end, at a speed)
// and stops there, through the IFrame Player API
// (https://developers.google.com/youtube/iframe_api_reference). Listening
// uses it to play one question of a practice test at a time. The player has
// no controls of its own, so a question can't be skipped through by accident.

interface YTPlayer {
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  destroy(): void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, number | string>;
      events: { onReady?: () => void; onStateChange?: (e: { data: number }) => void; onError?: () => void };
    },
  ) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** YouTube's player states. */
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

let loading: Promise<YTNamespace> | null = null;

/** Loads YouTube's player script once. */
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise((resolve, reject) => {
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(window.YT!);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      loading = null;
      reject(new Error('YouTube could not load'));
    };
    document.head.append(script);
  });
  return loading;
}

export type SegmentStatus = 'loading' | 'ready' | 'playing' | 'error';

/** A stretch of the video, in seconds. */
export interface Stretch {
  start: number;
  end: number;
}

/**
 * How far before a stretch the video may be before it's put back at its
 * start (an iPhone can ignore a seek before the video has played, and start
 * from 0:00); a seek can land a little early, on the frame before.
 */
const OFF_BY = 2;
/** How far past a stretch's end the video may be before it's put back at its start, rather than taken as just past the end. */
const FAR_PAST = 30;
/** After a seek, the video's time is left alone for a moment: it can still say where it was. */
const SEEK_SETTLES_MS = 400;
/** A play that arrives this soon after a stop belongs to the stopped stretch, not to a tap. */
const STOP_SETTLES_MS = 1500;

/**
 * The player for one video. `play` starts a stretch; `onEnd` is called when
 * it reaches its end (and the video pauses there). `home` is the stretch the
 * video is cued at, and, when `tapPlaysHome`, the one a tap on the video
 * itself plays (a phone can want that tap before the first play); otherwise
 * a tap just plays on. `stalled` is true when a play was
 * asked for but the video hasn't started after a moment.
 *
 * The end is watched by the clock, not by trusting the seek: once the video
 * plays, a video found well outside the stretch (an iPhone that started from
 * 0:00) is put back at its start, and the stretch ends at its end. A pause
 * by a tap on the video waits; the video's own end ends the stretch.
 */
export function useYouTubeSegment(videoId: string, home: Stretch, tapPlaysHome: boolean, onEnd: () => void) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  /** The stretch playing now, or null. */
  const stretch = useRef<Stretch | null>(null);
  /** The video has played since `play`, so its time is the stretch's, not the last one's. */
  const inside = useRef(false);
  const homeRef = useRef(home);
  homeRef.current = home;
  const tapRef = useRef(tapPlaysHome);
  tapRef.current = tapPlaysHome;
  /** When the video was last asked to seek, and to stop. */
  const soughtAt = useRef(0);
  const stoppedAt = useRef(0);
  const ended = useRef(onEnd);
  ended.current = onEnd;
  const [status, setStatus] = useState<SegmentStatus>('loading');
  const [started, setStarted] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [paused, setPaused] = useState(false);

  /** No stretch any more: the video pauses where it is. */
  const leave = useCallback(() => {
    stretch.current = null;
    inside.current = false;
    setPaused(false);
    player.current?.pauseVideo();
    setStatus((st) => (st === 'playing' ? 'ready' : st));
  }, []);

  /** The stretch is over: pause there and say so. */
  const finish = useCallback(() => {
    if (stretch.current === null) return;
    leave();
    ended.current();
  }, [leave]);

  const seek = useCallback((to: number) => {
    soughtAt.current = Date.now();
    player.current?.seekTo(to, true);
  }, []);

  /** Starts watching a stretch (the video is asked to be there already). */
  const watch = useCallback((s: Stretch) => {
    stretch.current = s;
    inside.current = false;
    setStarted(false);
    setPaused(false);
    setStatus('playing');
  }, []);

  useEffect(() => {
    let gone = false;
    loadApi().then(
      (YT) => {
        if (gone || !host.current) return;
        // The API replaces this element with its iframe: give it a child of ours, so React's own node stays.
        const el = document.createElement('div');
        host.current.replaceChildren(el);
        player.current = new YT.Player(el, {
          videoId,
          // Cued at the question, so even a play that ignores the seek starts there.
          playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3, cc_load_policy: 0, start: Math.floor(homeRef.current.start) },
          events: {
            onReady: () => !gone && setStatus('ready'),
            onStateChange: (e) => {
              if (e.data === PLAYING) {
                if (stretch.current === null) {
                  // The stopped stretch still starting (it was buffering): it stays stopped.
                  if (Date.now() - stoppedAt.current < STOP_SETTLES_MS) return player.current?.pauseVideo();
                  // A tap on the video itself, with nothing asked for: it plays the question, or just plays on.
                  if (!tapRef.current) return;
                  watch(homeRef.current);
                  player.current?.setPlaybackRate(1);
                  seek(homeRef.current.start);
                }
                inside.current = true;
                setStarted(true);
                setPaused(false);
              }
              if (e.data === PAUSED && stretch.current !== null) setPaused(true);
              if (e.data === ENDED && stretch.current !== null) finish();
            },
            onError: () => !gone && setStatus('error'),
          },
        });
      },
      () => !gone && setStatus('error'),
    );
    return () => {
      gone = true;
      player.current?.destroy();
      player.current = null;
    };
  }, [videoId, watch, finish, seek]);

  // While a stretch plays: back to its start when the video is well outside it, and stop at its end.
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      const p = player.current;
      const s = stretch.current;
      if (!p || !s) return;
      // Until it plays, the time can still be the last stretch's end.
      if (!inside.current || Date.now() - soughtAt.current < SEEK_SETTLES_MS) return;
      const t = p.getCurrentTime();
      if (t < s.start - OFF_BY || t > s.end + FAR_PAST) seek(s.start);
      else if (t >= s.end) finish();
    }, 150);
    return () => window.clearInterval(timer);
  }, [status, finish, seek]);

  // A play that doesn't start within a few seconds: say to tap the video.
  useEffect(() => {
    if (status !== 'playing' || started) return setStalled(false);
    const timer = window.setTimeout(() => setStalled(true), 2500);
    return () => window.clearTimeout(timer);
  }, [status, started]);

  const play = useCallback(
    (start: number, end: number, rate = 1) => {
      const p = player.current;
      if (!p) return;
      watch({ start, end });
      p.setPlaybackRate(rate);
      seek(start);
      p.playVideo();
    },
    [watch, seek],
  );

  /** Stops the stretch where it is, without it counting as heard to its end. */
  const stop = useCallback(() => {
    stoppedAt.current = Date.now();
    leave();
  }, [leave]);

  return { host, status, stalled, paused, play, stop };
}

/** Where the video goes: 16:9, the width of the screen. */
export function VideoFrame({ host }: { host: RefObject<HTMLDivElement | null> }) {
  return <div className="video-frame" ref={host} data-testid="video-frame" />;
}
