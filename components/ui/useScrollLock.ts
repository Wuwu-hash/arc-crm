import { useEffect } from "react";

// how many open overlays want the page held still (they can stack: search over a modal)
let locks = 0;

/** Holds the page still while an overlay is open. Phones scroll the whole document, so both html
    and body are locked; the last overlay to close lets go. `media` limits it to matching screens
    (Pip only covers the page on small ones). */
export function useScrollLock(active: boolean, media?: string) {
  useEffect(() => {
    if (!active || (media && !window.matchMedia(media).matches)) return;
    const root = document.documentElement;
    if (locks++ === 0) {
      root.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    return () => {
      if (--locks === 0) {
        root.style.overflow = "";
        document.body.style.overflow = "";
      }
    };
  }, [active, media]);
}
