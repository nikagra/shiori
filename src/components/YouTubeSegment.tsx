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

/**
 * The player for one video. `play` starts a stretch; `onEnd` is called when
 * it reaches its end (and the video pauses there). `stalled` is true when a
 * play was asked for but the video hasn't started after a moment: a phone
 * can want a tap on the video itself first.
 */
export function useYouTubeSegment(videoId: string, onEnd: () => void) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const until = useRef<number | null>(null);
  /** The stretch asked for is playing: it has reached PLAYING since `play`, so its time is the new one (not the last stretch's end). */
  const running = useRef(false);
  const ended = useRef(onEnd);
  ended.current = onEnd;
  const [status, setStatus] = useState<SegmentStatus>('loading');
  const [started, setStarted] = useState(false);
  const [stalled, setStalled] = useState(false);

  /** The stretch is over: pause there and say so. */
  const finish = useCallback(() => {
    if (until.current === null) return;
    until.current = null;
    running.current = false;
    player.current?.pauseVideo();
    setStatus('ready');
    ended.current();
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
          playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3, cc_load_policy: 0 },
          events: {
            onReady: () => !gone && setStatus('ready'),
            onStateChange: (e) => {
              if (e.data === PLAYING && until.current !== null) {
                running.current = true;
                setStarted(true);
              }
              // The video's own end, or a tap on it that paused it: the stretch is over too.
              if ((e.data === ENDED || e.data === PAUSED) && running.current) finish();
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
  }, [videoId]);

  // While a stretch plays, stop at its end.
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      const p = player.current;
      if (p && running.current && until.current !== null && p.getCurrentTime() >= until.current) finish();
    }, 150);
    return () => window.clearInterval(timer);
  }, [status, finish]);

  // A play that doesn't start within a few seconds: say to tap the video.
  useEffect(() => {
    if (status !== 'playing' || started) return setStalled(false);
    const timer = window.setTimeout(() => setStalled(true), 2500);
    return () => window.clearTimeout(timer);
  }, [status, started]);

  const play = useCallback((start: number, end: number, rate = 1) => {
    const p = player.current;
    if (!p) return;
    until.current = end;
    running.current = false;
    setStarted(false);
    p.setPlaybackRate(rate);
    p.seekTo(start, true);
    p.playVideo();
    setStatus('playing');
  }, []);

  return { host, status, stalled, play };
}

/** Where the video goes: 16:9, the width of the screen. */
export function VideoFrame({ host }: { host: RefObject<HTMLDivElement | null> }) {
  return <div className="video-frame" ref={host} data-testid="video-frame" />;
}
