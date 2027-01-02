import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalStore } from "./local-store";

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, text: string) => stored.set(key, text),
    removeItem: (key: string) => stored.delete(key),
  });
});

const create = () =>
  createLocalStore<string>(
    "new",
    (value) => (value === undefined ? "broken" : `read ${value}`),
    "old",
  );

describe("keeping a value in the browser", () => {
  it("moves on from where an older version kept it", () => {
    const store = create();
    expect(store.read()).toBeNull();
    stored.set("old", "1");
    expect(store.read()).toBe("read 1");
    store.write("2");
    expect(store.read()).toBe("read 2");
    // The older version may still be open in another tab.
    expect(stored.get("old")).toBe("1");
  });

  it("deletes both", () => {
    stored.set("old", "1");
    stored.set("new", "2");
    const store = create();
    store.write(null);
    expect(stored.size).toBe(0);
    expect(store.read()).toBeNull();
  });

  it("passes on what it cannot read, and does not lose it", () => {
    stored.set("new", "{");
    expect(create().read()).toBe("broken");
    expect(stored.get("new")).toBe("{");
  });
});
