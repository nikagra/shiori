import { useCallback, useState } from 'react';

// Per-device preferences, kept in localStorage. Furigana prefs describe you,
// not the device, so they live on the server instead (see furigana.ts).

export interface Settings {
  autoPlay: boolean;
  listenFirst: boolean;
  pageSize: number;
  /** The list the check pass takes words from; null for all lists. */
  checkList: number | null;
  /** The list the dictionary adds words to when you didn't come from a list: the last one you added to that way. */
  addList: number | null;
  /** Questions in a kanji test go; null for all of them. */
  kanjiGoSize: number | null;
}

const DEFAULTS: Settings = {
  autoPlay: true,
  listenFirst: false,
  pageSize: 12,
  checkList: null,
  addList: null,
  kanjiGoSize: 20,
};
const KEY = 'shiori.settings';

function load(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState(load);
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Private mode: keep the setting for this session only.
      }
      return next;
    });
  }, []);
  return [settings, update];
}
