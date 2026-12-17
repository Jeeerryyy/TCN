import React, { createContext } from 'react';

const HMR_CONTEXT_REGISTRY_KEY = '__TCN_HMR_REACT_CONTEXTS__';

/**
 * Preserves React Context object identity across Vite HMR updates in dev mode
 * so fast-refresh edits never detach a mounted Provider from its Consumers.
 */
export function createHmrContext<T>(key: string): React.Context<T | undefined> {
  if (import.meta.env?.DEV && typeof globalThis !== 'undefined') {
    const store = globalThis as Record<string, unknown>;
    let map = store[HMR_CONTEXT_REGISTRY_KEY] as Map<string, React.Context<unknown>> | undefined;
    if (!map) {
      map = new Map<string, React.Context<unknown>>();
      store[HMR_CONTEXT_REGISTRY_KEY] = map;
    }
    const existing = map.get(key);
    if (existing) {
      return existing as React.Context<T | undefined>;
    }
    const created = createContext<T | undefined>(undefined);
    map.set(key, created as React.Context<unknown>);
    return created;
  }
  return createContext<T | undefined>(undefined);
}
