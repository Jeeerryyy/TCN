import { useEffect, useState } from 'react';

/**
 * Provides a 1-second monotonic tick counter isolated to components with active timers.
 * Stops ticking immediately when `enabled` is false.
 */
export function useLiveTick(enabled: boolean): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [enabled]);

  return tick;
}
