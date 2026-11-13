import type { ShuffleActionType } from "@/lib/types";

export type Chapter = 1 | 2 | 3;

/** 52 x 51 x 50 ... x 1: every way to order a deck. */
export const FIFTY_TWO_FACTORIAL = 80658175170943878571660636856403766975289505440883277824000000000000n;

export const DEAL_INTERVAL_MS = 120;
/** Longer than a move takes to play, so each demo step finishes before the next. */
export const DEMO_STEP_MS = 1800;

/** Chapter 2's demo: a cut that barely matters, then the seven riffles that do. */
export const DEMO_SCRIPT: ShuffleActionType[] = [
  "split",
  "riffle",
  "riffle",
  "riffle",
  "riffle",
  "riffle",
  "riffle",
  "riffle",
];

export const CHAPTERS: Record<Chapter, { title: string; body: string[] }> = {
  1: {
    title: "The number",
    body: [
      "The first card can be any of 52. The next, any of the 51 left. Then 50. Multiply all the way down and you get every way a deck can be ordered.",
      "That is about 8 followed by 67 zeros.",
      "If all 117 billion people who ever lived had shuffled once a second since the Big Bang, they would have made about 5 × 10²⁸ shuffles. That is not a dent.",
    ],
  },
  2: {
    title: "Why shuffling matters",
    body: [
      "A new deck comes in a known order, and a cut only rotates it. Every cut deck has been seen countless times.",
      "Riffles are what mix it, and it takes about 7 of them (Bayer and Diaconis, 1992). Overhand mixes far more slowly.",
      "A new deck is one unbroken run. The meter counts how many pieces shuffling has broken it into. A truly random deck sits around 26.",
    ],
  },
  3: {
    title: "Your deck",
    body: [
      "Shuffle with the four moves, then lock it in.",
      "Mix it properly and the order in front of you has almost certainly never existed before.",
    ],
  },
};

/** How many orders are possible for the first `cardsDealt` cards. */
export function orderingsAfter(cardsDealt: number): bigint {
  const dealt = Math.max(0, Math.min(52, Math.floor(cardsDealt)));
  let orderings = 1n;
  for (let index = 0; index < dealt; index += 1) {
    orderings *= BigInt(52 - index);
  }
  return orderings;
}

export function formatBig(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const STORY_SEEN_KEY = "fiftytwo.storySeen";

// Storage throws in some private windows; the story just plays again.
export function readStorySeen(): boolean {
  try {
    return window.localStorage.getItem(STORY_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markStorySeen(): void {
  try {
    window.localStorage.setItem(STORY_SEEN_KEY, "1");
  } catch {
    // Nothing to do: the visitor sees the story again next time.
  }
}
