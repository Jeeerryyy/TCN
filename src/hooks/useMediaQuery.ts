import { useEffect, useState } from 'react';

/**
 * Tracks viewport width against a CSS media query breakpoint so heavy views
 * mount either the mobile cards OR desktop table rather than both in hidden DOM nodes.
 */
export function useIsDesktop(breakpointPx = 768): boolean {
  const query = `(min-width: ${breakpointPx}px)`;
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
