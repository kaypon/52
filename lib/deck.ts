import type { CardId, DeckOrder, ShuffleAction, ShuffleActionType, Rank, Suit } from "@/lib/types";

export const SUITS: Suit[] = ["S", "H", "D", "C"];
export const RANKS: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const MIN_ACTION_COUNT = 6;
export const MIN_DURATION_MS = 5_000;
export const NICKNAME_PATTERN = /^[a-zA-Z0-9 _-]{2,24}$/;

export function createCanonicalDeck(): DeckOrder {
  return SUITS.flatMap((suit) => RANKS.map((rank) => `${rank}${suit}` as CardId));
}

export function normalizeDeck(deck: string[]): DeckOrder {
  return deck.map((card) => card.trim().toUpperCase()) as DeckOrder;
}

export function validateDeckOrder(deck: string[]): { isValid: boolean; reason?: string } {
  const canonical = new Set(createCanonicalDeck());
  if (deck.length !== 52) {
    return { isValid: false, reason: "A valid deck must contain exactly 52 cards." };
  }

  const seen = new Set<string>();
  for (const card of deck) {
    if (!canonical.has(card as CardId)) {
      return { isValid: false, reason: `Card "${card}" is not a recognized card id.` };
    }
    if (seen.has(card)) {
      return { isValid: false, reason: `Card "${card}" appears more than once.` };
    }
    seen.add(card);
  }

  return { isValid: true };
}

export function splitDeck(deck: DeckOrder, cutIndex = randomInt(20, 32)): { deck: DeckOrder; meta: ShuffleAction["meta"] } {
  const nextDeck = [...deck.slice(cutIndex), ...deck.slice(0, cutIndex)] as DeckOrder;
  return { deck: nextDeck, meta: { cutIndex } };
}

/**
 * A riffle the way the maths models it (Gilbert, Shannon and Reeds): cut
 * about in half, then let cards fall one at a time, each from a packet with
 * odds in proportion to how many cards it still holds. This is the shuffle
 * the "seven riffles mix a deck" result is about.
 */
export function riffleShuffle(deck: DeckOrder): { deck: DeckOrder; meta: ShuffleAction["meta"] } {
  // A fair coin per card puts the cut near the middle; keep both packets non-empty.
  let cutIndex = 0;
  for (let index = 0; index < deck.length; index += 1) {
    if (Math.random() < 0.5) {
      cutIndex += 1;
    }
  }
  cutIndex = Math.max(1, Math.min(deck.length - 1, cutIndex));

  const left = deck.slice(0, cutIndex);
  const right = deck.slice(cutIndex);
  const shuffled: CardId[] = [];
  let nextLeft = 0;
  let nextRight = 0;

  while (nextLeft < left.length || nextRight < right.length) {
    const leftRemaining = left.length - nextLeft;
    const rightRemaining = right.length - nextRight;
    if (Math.random() * (leftRemaining + rightRemaining) < leftRemaining) {
      shuffled.push(left[nextLeft]);
      nextLeft += 1;
    } else {
      shuffled.push(right[nextRight]);
      nextRight += 1;
    }
  }

  return {
    deck: shuffled as DeckOrder,
    meta: {
      cutIndex,
      dropsFromLeft: left.length,
      dropsFromRight: right.length,
    },
  };
}

export function overhandShuffle(deck: DeckOrder): { deck: DeckOrder; meta: ShuffleAction["meta"] } {
  const remaining = [...deck];
  const packets: CardId[][] = [];

  while (remaining.length > 0) {
    const take = Math.min(remaining.length, randomInt(2, 8));
    packets.unshift(remaining.splice(0, take) as CardId[]);
  }

  return {
    deck: packets.flat() as DeckOrder,
    meta: {
      packets: packets.length,
    },
  };
}

export function randomizeDeck(deck: DeckOrder): { deck: DeckOrder; meta: ShuffleAction["meta"] } {
  const clone = [...deck];
  for (let index = clone.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [clone[index], clone[swapIndex]] = [clone[swapIndex], clone[index]];
  }

  return {
    deck: clone as DeckOrder,
    meta: {
      swaps: clone.length - 1,
    },
  };
}

export function applyShuffleAction(deck: DeckOrder, type: ShuffleActionType): { deck: DeckOrder; action: ShuffleAction } {
  const result =
    type === "split"
      ? splitDeck(deck)
      : type === "riffle"
        ? riffleShuffle(deck)
        : type === "overhand"
          ? overhandShuffle(deck)
          : randomizeDeck(deck);

  return {
    deck: result.deck,
    action: {
      type,
      at: new Date().toISOString(),
      meta: result.meta,
    },
  };
}

export function validateNickname(nickname?: string): { isValid: boolean; reason?: string } {
  if (!nickname) {
    return { isValid: true };
  }

  if (!NICKNAME_PATTERN.test(nickname)) {
    return {
      isValid: false,
      reason: "Nickname must be 2-24 characters using letters, numbers, spaces, hyphens, or underscores.",
    };
  }

  return { isValid: true };
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
