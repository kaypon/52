import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHAPTERS,
  DEMO_SCRIPT,
  FIFTY_TWO_FACTORIAL,
  formatBig,
  markStorySeen,
  orderingsAfter,
  readStorySeen,
} from "@/lib/story";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("story maths", () => {
  it("counts orderings as cards are dealt", () => {
    expect(orderingsAfter(0)).toBe(1n);
    expect(orderingsAfter(1)).toBe(52n);
    expect(orderingsAfter(2)).toBe(2652n);
    expect(orderingsAfter(52)).toBe(FIFTY_TWO_FACTORIAL);
    expect(orderingsAfter(99)).toBe(FIFTY_TWO_FACTORIAL);
    expect(orderingsAfter(-3)).toBe(1n);
  });

  it("formats big numbers with commas", () => {
    expect(formatBig(2652n)).toBe("2,652");
    expect(formatBig(FIFTY_TWO_FACTORIAL)).toBe(
      "80,658,175,170,943,878,571,660,636,856,403,766,975,289,505,440,883,277,824,000,000,000,000",
    );
  });

  it("scripts a cut then seven riffles", () => {
    expect(DEMO_SCRIPT[0]).toBe("split");
    expect(DEMO_SCRIPT.filter((type) => type === "riffle")).toHaveLength(7);
  });

  it("keeps every chapter short", () => {
    for (const chapter of [1, 2, 3] as const) {
      expect(CHAPTERS[chapter].body.length).toBeLessThanOrEqual(3);
    }
  });
});

describe("story memory", () => {
  it("remembers the story was seen", () => {
    localStorage.clear();
    expect(readStorySeen()).toBe(false);
    markStorySeen();
    expect(readStorySeen()).toBe(true);
  });

  it("survives blocked storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readStorySeen()).toBe(false);
    expect(() => markStorySeen()).not.toThrow();
  });
});
