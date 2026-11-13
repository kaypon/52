// Where every card sits and how each move plays, as plain numbers. No
// three.js in here: the view tweens through these poses, and tests check them.
//
// The table is the XY plane seen from +Z: x runs right, y runs up the
// screen, z is height above the felt. Rotations are radians.
import type { CardId, DeckOrder, ShuffleAction, ShuffleActionType } from "@/lib/types";

export type CardPose = {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  /** Multiplier on the resting card size; piles are shown larger than the spread. */
  scale: number;
};

export type MovePlan = {
  /** Total time; the stages share it equally. */
  durationMs: number;
  stages: Map<CardId, CardPose>[];
};

/** How long a full shuffle move takes to play. The one number to change for faster or slower moves. */
export const MAX_MOVE_MS = 1400;
/** Width over height of a playing card. */
export const CARD_ASPECT = 2.5 / 3.5;
/** Gap between cards in a pile, in world units at scale 1. */
export const CARD_THICKNESS = 0.012;

const VIEW_HALF = 5;
const FILL = 0.94;
const CELL_FILL = 0.88;
const PILE_SCALE = 1.9;
const GRIDS = [13, 9, 7];

/** The box of table the camera frames. */
export function viewBounds(aspect: number): { halfW: number; halfH: number } {
  return aspect >= 1
    ? { halfW: VIEW_HALF, halfH: VIEW_HALF / aspect }
    : { halfW: VIEW_HALF * aspect, halfH: VIEW_HALF };
}

type Grid = { columns: number; cellW: number; cellH: number; cardW: number };

function gridFor(count: number, aspect: number): Grid {
  const { halfW, halfH } = viewBounds(aspect);
  let best: Grid | null = null;
  for (const columns of GRIDS) {
    const rows = Math.ceil(count / columns);
    const cellW = (2 * halfW * FILL) / columns;
    const cellH = (2 * halfH * FILL) / rows;
    const cardW = Math.min(cellW * CELL_FILL, cellH * CELL_FILL * CARD_ASPECT);
    if (!best || cardW > best.cardW) {
      best = { columns, cellW, cellH, cardW };
    }
  }
  return best!;
}

/** Card size at rest, so the view can size its meshes to the layout. */
export function cardSize(aspect: number): { w: number; h: number } {
  const { cardW } = gridFor(52, aspect);
  return { w: cardW, h: cardW / CARD_ASPECT };
}

// A small fixed tilt per slot, so the spread looks dealt by hand rather than typeset.
const slotTilt = (index: number) => Math.sin(index * 12.9898) * 0.035;

/** The resting layout: every card face up and readable, in reading order. */
export function spreadPoses(order: DeckOrder, aspect: number): Map<CardId, CardPose> {
  const { columns, cellW, cellH } = gridFor(order.length, aspect);
  const rows = Math.ceil(order.length / columns);
  const poses = new Map<CardId, CardPose>();
  order.forEach((card, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    poses.set(card, {
      x: (column - (columns - 1) / 2) * cellW,
      y: ((rows - 1) / 2 - row) * cellH,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: slotTilt(index),
      scale: 1,
    });
  });
  return poses;
}

/** One squared pile in the middle of the table, first card on top. */
export function stackPoses(order: DeckOrder): Map<CardId, CardPose> {
  const poses = new Map<CardId, CardPose>();
  order.forEach((card, index) => {
    poses.set(card, {
      x: 0,
      y: 0,
      z: (order.length - 1 - index) * CARD_THICKNESS * PILE_SCALE,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scale: PILE_SCALE,
    });
  });
  return poses;
}

function cutIndexFrom(meta: ShuffleAction["meta"] | undefined): number | null {
  const cut = meta?.cutIndex;
  return typeof cut === "number" && Number.isInteger(cut) && cut >= 1 && cut <= 51 ? cut : null;
}

/** Runs of cards that stayed together, in their new order. */
function packetsOf(before: DeckOrder, after: DeckOrder): CardId[][] {
  const was = new Map(before.map((card, index) => [card, index]));
  const packets: CardId[][] = [];
  after.forEach((card, index) => {
    const follows = index > 0 && was.get(card) === (was.get(after[index - 1]) ?? -2) + 1;
    if (follows) {
      packets[packets.length - 1].push(card);
    } else {
      packets.push([card]);
    }
  });
  return packets;
}

/** The middle of a move: the bit that looks like the shuffle it is. */
function playStage(
  type: ShuffleActionType,
  before: DeckOrder,
  after: DeckOrder,
  cut: number | null,
  aspect: number,
): Map<CardId, CardPose> | null {
  const unit = cardSize(aspect).w * PILE_SCALE;
  const lift = CARD_THICKNESS * PILE_SCALE;
  const stage = stackPoses(before);
  const afterIndex = new Map(after.map((card, index) => [card, index]));

  if (type === "split") {
    if (cut === null) return null;
    // The top packet slides off to the side, ready to go underneath.
    before.slice(0, cut).forEach((card) => {
      const pose = stage.get(card)!;
      stage.set(card, { ...pose, x: unit * 1.25, rotZ: -0.12 });
    });
    return stage;
  }

  if (type === "riffle") {
    if (cut === null) return null;
    // Two halves face each other, each card already at the height it will fall to.
    before.forEach((card, index) => {
      const side = index < cut ? -1 : 1;
      stage.set(card, {
        ...stage.get(card)!,
        x: side * unit * 0.8,
        z: (after.length - 1 - (afterIndex.get(card) ?? index)) * lift + lift,
        rotY: side * 0.45,
        rotZ: side * 0.2,
      });
    });
    return stage;
  }

  if (type === "overhand") {
    // Packets peeled off the top, laid out in the order they will restack.
    const packets = packetsOf(before, after);
    packets.forEach((packet, packetIndex) => {
      const across = packets.length > 1 ? packetIndex / (packets.length - 1) - 0.5 : 0;
      packet.forEach((card, indexInPacket) => {
        stage.set(card, {
          ...stage.get(card)!,
          x: across * unit * 3.2,
          y: -across * unit * 0.5,
          z: (packet.length - 1 - indexInPacket) * lift,
          rotZ: across * 0.5,
        });
      });
    });
    return stage;
  }

  // Randomize: thrown all over the table.
  const { halfW, halfH } = viewBounds(aspect);
  after.forEach((card, index) => {
    const seed = index * 78.233 + (afterIndex.size - index) * 12.9898;
    const noise = (n: number) => {
      const value = Math.sin(seed * n) * 43758.5453;
      return (value - Math.floor(value)) * 2 - 1;
    };
    stage.set(card, {
      x: noise(1) * halfW * 0.7,
      y: noise(2) * halfH * 0.7,
      z: (after.length - index) * lift,
      rotX: 0,
      rotY: 0,
      rotZ: noise(3) * Math.PI,
      scale: 1.3,
    });
  });
  return stage;
}

/**
 * The poses a move passes through, ending on the readable spread of the new
 * order. A move with no type (a reset) or under reduced motion goes straight
 * there; one whose details are missing gathers and respreads without the show.
 */
export function planMove(
  type: ShuffleActionType | null,
  before: DeckOrder,
  after: DeckOrder,
  meta: ShuffleAction["meta"] | undefined,
  aspect: number,
  reducedMotion: boolean,
): MovePlan {
  const rest = spreadPoses(after, aspect);
  if (reducedMotion) {
    return { durationMs: 0, stages: [rest] };
  }
  if (type === null) {
    return { durationMs: MAX_MOVE_MS * 0.4, stages: [rest] };
  }

  const play = playStage(type, before, after, cutIndexFrom(meta), aspect);
  if (!play) {
    return { durationMs: MAX_MOVE_MS * 0.65, stages: [stackPoses(after), rest] };
  }
  return { durationMs: MAX_MOVE_MS, stages: [stackPoses(before), play, stackPoses(after), rest] };
}
