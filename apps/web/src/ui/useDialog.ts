// The keyboard of a modal window (WAI-ARIA dialog pattern): focus starts inside, Tab stays inside, Escape closes the
// top window only, and the focus goes back to where it was when the window closes. Shared by every window of the
// game screen (feeds, popups, menu).
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** The windows that are open, the top one last */
const open: HTMLElement[] = [];

/**
 * `box` is the element with role="dialog"; `first` picks where the focus starts (the first focusable by default).
 * Returns the key handler for the dialog element.
 */
export function useDialog(
  box: RefObject<HTMLElement | null>,
  onClose: () => void,
  first?: (dialog: HTMLElement) => HTMLElement | null | undefined,
) {
  // The handler may change on every render (the game loop renders every tick); the listener keeps the latest
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const pick = useRef(first);

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open.push(dialog);
    (pick.current?.(dialog) ?? dialog.querySelector<HTMLElement>(FOCUSABLE) ?? dialog).focus();
    // Escape works wherever the focus is, also after a purchase has turned the focused button off
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open.at(-1) === dialog) close.current();
    };
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('keydown', onEscape);
      open.splice(open.indexOf(dialog), 1);
      opener?.focus();
    };
  }, [box]);

  /** Keeps Tab and Shift+Tab inside the window */
  return (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const firstItem = items[0]!;
    const lastItem = items.at(-1)!;
    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  };
}
