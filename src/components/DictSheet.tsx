import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { replaceHash } from '../nav';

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
  inSheet: boolean;
}

const PagePlace: Place = {
  replace: replaceHash,
  back: () => (history.length > 1 ? history.back() : (location.hash = '#/dict')),
  inSheet: false,
};

const PlaceContext = createContext<Place>(PagePlace);

export const usePlace = () => useContext(PlaceContext);

/** Addresses the sheet opens: the dictionary's search and entries, and kanji pages (not Add many words, a page of its own). */
export function opensInSheet(href: string): boolean {
  if (href.startsWith('#/dict/many')) return false;
  return /^#\/dict(?:[/?]|$)/.test(href) || /^#\/kanji\/[^/?]/.test(href);
}

/** True while the sheet is open: the screen underneath leaves its keys alone (a 1 typed there isn't a grade). */
export const sheetIsOpen = () => document.querySelector('[data-dict-sheet]') !== null;

export function DictSheet({ place, onClose, children }: { place: Place; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Dictionary" data-dict-sheet>
        <div className="sheet__bar">
          <span className="sheet__grip" aria-hidden="true" />
          <button type="button" className="sheet__close" aria-label="Close the dictionary" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="sheet__body">
          <PlaceContext.Provider value={place}>{children}</PlaceContext.Provider>
        </div>
      </section>
    </>
  );
}
