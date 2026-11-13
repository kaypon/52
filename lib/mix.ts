import { createCanonicalDeck } from "@/lib/deck";
import type { DeckOrder, ShuffleAction } from "@/lib/types";

/** Riffles it takes to mix a deck (Bayer and Diaconis, 1992). */
export const RIFFLES_TO_MIX = 7;
/** Average rising-sequence count of a uniformly random 52-card deck. */
export const RANDOM_RISING_MEAN = 26.5;

export type MixVerdict = { wellMixed: boolean; riffles: number; usedRandomize: boolean };

const FACTORY_INDEX = new Map(createCanonicalDeck().map((card, index) => [card, index]));

/**
 * Rising sequences relative to factory order: a fresh deck is one long run,
 * and every riffle can at most double the count. A picture of how mixed the
 * deck is, not a proof.
 */
export function countRisingSequences(deck: DeckOrder): number {
  const positions = new Array<number>(deck.length);
  deck.forEach((card, position) => {
    positions[FACTORY_INDEX.get(card) ?? 0] = position;
  });

  let sequences = 1;
  for (let index = 0; index + 1 < positions.length; index += 1) {
    if (positions[index + 1] < positions[index]) {
      sequences += 1;
    }
  }
  return sequences;
}

/** Decided from the action log, because the meter can be fooled. */
export function assessMix(actions: Pick<ShuffleAction, "type">[]): MixVerdict {
  const riffles = actions.filter((action) => action.type === "riffle").length;
  const usedRandomize = actions.some((action) => action.type === "randomize");
  return { wellMixed: usedRandomize || riffles >= RIFFLES_TO_MIX, riffles, usedRandomize };
}

export function mixProgressLabel(verdict: MixVerdict): string {
  return verdict.wellMixed ? "Fully mixed" : `${verdict.riffles} of ${RIFFLES_TO_MIX} riffles`;
}
