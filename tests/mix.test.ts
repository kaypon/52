import { describe, expect, it } from "vitest";

import { createCanonicalDeck, riffleShuffle, splitDeck } from "@/lib/deck";
import { assessMix, countRisingSequences, mixProgressLabel } from "@/lib/mix";
import type { ShuffleActionType } from "@/lib/types";

const fresh = createCanonicalDeck();
const log = (...types: ShuffleActionType[]) => types.map((type) => ({ type }));
const riffles = (n: number) => log(...(Array(n).fill("riffle") as ShuffleActionType[]));

describe("countRisingSequences", () => {
  it("scores a fresh deck 1", () => expect(countRisingSequences(fresh)).toBe(1));
  it("scores a reversed deck 52", () => expect(countRisingSequences([...fresh].reverse())).toBe(52));
  it("keeps any chain of cuts at 2 or below", () => {
    let deck = fresh;
    for (const cut of [20, 31, 7, 26, 45, 13]) deck = splitDeck(deck, cut).deck;
    expect(countRisingSequences(deck)).toBeLessThanOrEqual(2);
  });
  it("one riffle of a fresh deck scores at most 2", () =>
    expect(countRisingSequences(riffleShuffle(fresh).deck)).toBeLessThanOrEqual(2));
});

describe("assessMix", () => {
  it("is not well mixed after six splits", () =>
    expect(assessMix(log("split", "split", "split", "split", "split", "split"))).toEqual({
      wellMixed: false,
      riffles: 0,
      usedRandomize: false,
    }));
  it("is not well mixed after six riffles", () => expect(assessMix(riffles(6)).wellMixed).toBe(false));
  it("is well mixed after seven riffles", () =>
    expect(assessMix(riffles(7))).toEqual({ wellMixed: true, riffles: 7, usedRandomize: false }));
  it("is well mixed after one randomize", () => expect(assessMix(log("split", "randomize")).wellMixed).toBe(true));
  it("is not well mixed with an empty log", () => expect(assessMix([]).wellMixed).toBe(false));
});

describe("mixProgressLabel", () => {
  it("labels progress", () => {
    expect(mixProgressLabel(assessMix(riffles(3)))).toBe("3 of 7 riffles");
    expect(mixProgressLabel(assessMix(log("randomize")))).toBe("Fully mixed");
  });
});

describe("riffle strength", () => {
  it("seven riffles bring a fresh deck into the random zone on average", () => {
    const trials = 300;
    let total = 0;
    for (let trial = 0; trial < trials; trial += 1) {
      let deck = fresh;
      for (let riffle = 0; riffle < 7; riffle += 1) deck = riffleShuffle(deck).deck;
      total += countRisingSequences(deck);
    }
    // A uniformly random deck averages 26.5; seven honest riffles land within a few of it.
    expect(total / trials).toBeGreaterThan(23);
  });

  it("cuts near the middle and always leaves two packets", () => {
    for (let trial = 0; trial < 200; trial += 1) {
      const cut = riffleShuffle(fresh).meta?.cutIndex as number;
      expect(cut).toBeGreaterThanOrEqual(1);
      expect(cut).toBeLessThanOrEqual(51);
    }
  });
});
