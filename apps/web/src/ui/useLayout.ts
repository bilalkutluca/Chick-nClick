import { useEffect, useState } from 'react';

/** Side panel on wide screens, bottom panel with tabs at the bottom on tall ones (GDD §1, PBI-35) */
export type Layout = 'side' | 'bottom';

/** Width greater than height gives the side layout; a square or taller screen gives the bottom layout. */
export function layoutFor(width: number, height: number): Layout {
  return width > height ? 'side' : 'bottom';
}

/** The layout of the window, updated when it is resized or the phone is turned. */
export function useLayout(win: Window = window): Layout {
  const [layout, setLayout] = useState(() => layoutFor(win.innerWidth, win.innerHeight));
  useEffect(() => {
    const update = () => setLayout(layoutFor(win.innerWidth, win.innerHeight));
    win.addEventListener('resize', update);
    win.addEventListener('orientationchange', update);
    return () => {
      win.removeEventListener('resize', update);
      win.removeEventListener('orientationchange', update);
    };
  }, [win]);
  return layout;
}
