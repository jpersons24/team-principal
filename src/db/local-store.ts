import { useSyncExternalStore } from "react";

/** One value kept in this browser, shared by every tab. */
export function createLocalStore<T>(
  key: string,
  /** Makes sense of what is stored, which is undefined if it is not JSON. */
  understand: (value: unknown) => T | null,
  /** Where an older version of the game kept it. Read if there is nothing new. */
  oldKey?: string,
) {
  const listeners = new Set<() => void>();
  let cachedText: string | null = null;
  let cachedValue: T | null = null;
  /** Only set while the browser refuses to store it, as in some private windows. */
  let memoryText: string | null = null;

  function parse(text: string | null): T | null {
    if (!text) return null;
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      // Not JSON, so there is no value.
    }
    try {
      return understand(value);
    } catch {
      return null;
    }
  }

  function read(): T | null {
    let text = memoryText;
    try {
      text = memoryText ?? localStorage.getItem(key);
      if (text === null && oldKey) text = localStorage.getItem(oldKey);
    } catch {
      // Storage is blocked; the copy in memory still works.
    }
    if (text !== cachedText) {
      cachedText = text;
      cachedValue = parse(text);
    }
    return cachedValue;
  }

  function write(value: T | null): void {
    memoryText = value && JSON.stringify(value);
    try {
      if (memoryText) localStorage.setItem(key, memoryText);
      else {
        localStorage.removeItem(key);
        if (oldKey) localStorage.removeItem(oldKey);
      }
      // The browser has it now, so another tab can change or delete it.
      memoryText = null;
    } catch {
      // Storage is blocked or full; keep playing from memory.
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  }

  /** The value, null if there is none, or undefined before the page is ready. */
  const useValue = (): T | null | undefined =>
    useSyncExternalStore(subscribe, read, () => undefined);

  return { read, write, useValue };
}
