import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { readHash, replaceHash } from '../nav';

// The dictionary from anywhere (Mikita, 3 and 17 Dec 2026): a link to the
// dictionary or a kanji's page opens it in a sheet over the screen you're
// on, so a review or a drill waits underneath, where you left it. Inside the
// sheet, its links move within it; a link anywhere else closes it and goes
// there. On its own page (#/dict, #/kanji/構) the dictionary stays a page.

/**
 * Where the dictionary's screens are shown: the page (the address) or the
 * sheet (its own trail of places). `replace` rewrites the current place
 * (the search keeps what you typed); `back` goes one place back.
 */
export interface Place {
  replace: (hash: string) => void;
  back: () => void;
}

const PagePlace: Place = {
  replace: replaceHash,
  back: () => (history.length > 1 ? history.back() : (location.hash = '#/dict')),
};

const PlaceContext = createContext<Place>(PagePlace);

export const usePlace = () => useContext(PlaceContext);

/** True for a screen shown in the sheet rather than on its page. */
export const useInSheet = () => useContext(PlaceContext) !== PagePlace;

/**
 * The dictionary's own addresses, in one place: its search and entries
 * (#/dict, #/dict/1358280) and kanji pages (#/kanji/構), not Add many words
 * (#/dict/many, a page of its own). #/kanji alone is the kanji search.
 */
export const isDictRoute = (parts: readonly string[]) => (parts[0] === 'dict' && parts[1] !== 'many') || parts[0] === 'kanji';

/** A grammar point or family (#/grammar/node): Reading's grammar notes open it in the sheet, too. */
export const isGrammarRoute = (parts: readonly string[]) => parts[0] === 'grammar' && !!parts[1];

/** The screens the sheet shows: the dictionary's and the grammar map's points. */
export const isSheetRoute = (parts: readonly string[]) => isDictRoute(parts) || isGrammarRoute(parts);

/** Links the sheet opens: the dictionary's addresses and grammar points, but not #/kanji alone (a search for kanji, a page). */
export function opensInSheet(href: string): boolean {
  if (!href.startsWith('#/')) return false;
  const { parts } = readHash(href);
  return isSheetRoute(parts) && !(parts[0] === 'kanji' && !parts[1]);
}

/** Tells the screen under the sheet that it closed, so a screen showing what the sheet can change (a list's words) loads again. */
export const SHEET_CLOSED = 'shiori:sheet-closed';

export function useOnSheetClosed(reload: () => void) {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => {
    const on = () => ref.current();
    window.addEventListener(SHEET_CLOSED, on);
    return () => window.removeEventListener(SHEET_CLOSED, on);
  }, []);
}

/** True while the sheet is open: the screen underneath leaves its keys alone (a 1 typed there isn't a grade). */
export const sheetIsOpen = () => document.querySelector('[data-dict-sheet]') !== null;

/** `at`: the place shown, so a new one starts at its top. */
export function DictSheet({ place, at, onClose, children }: { place: Place; at: string; onClose: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Focus moves into the sheet (the screen underneath is inert), unless something in it took it (the search box).
  useEffect(() => {
    if (!sheet.current?.contains(document.activeElement)) sheet.current?.focus();
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [at]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Escape in a box you're typing in (a memory hook) doesn't throw the sheet and the text away.
      if (e.key === 'Escape' && !(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'))) onClose();
    };
    window.addEventListener('keydown', onKey);
    // The screen underneath stays put while the sheet scrolls.
    document.body.classList.add('sheet-open');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('sheet-open');
    };
  }, [onClose]);

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <section ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-label="Dictionary" tabIndex={-1} data-dict-sheet>
        <div className="sheet__bar">
          <span className="sheet__grip" aria-hidden="true" />
          <button type="button" className="sheet__close" aria-label="Close the dictionary" onClick={onClose}>
            ×
          </button>
        </div>
        <div ref={body} className="sheet__body">
          <PlaceContext.Provider value={place}>{children}</PlaceContext.Provider>
        </div>
      </section>
    </>
  );
}
