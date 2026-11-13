import { describe, expect, it } from "vitest";

import { MAX_MOVE_MS, planMove, spreadPoses, stackPoses, viewBounds } from "@/components/deck/layout";
import { applyShuffleAction, createCanonicalDeck } from "@/lib/deck";
import type { ShuffleAction } from "@/lib/types";

const fresh = createCanonicalDeck();
const WIDE = 16 / 9;
const cases = (["split", "riffle", "overhand", "randomize"] as const).map((type) => {
  const { deck, action } = applyShuffleAction(fresh, type);
  return { type, after: deck, meta: action.meta };
});

describe("spreadPoses", () => {
  it.each([WIDE, 1, 9 / 19.5])("keeps all 52 cards inside the view at aspect %s", (aspect) => {
    const { halfW, halfH } = viewBounds(aspect);
    const poses = spreadPoses(fresh, aspect);
    expect(poses.size).toBe(52);
    for (const pose of poses.values()) {
      expect(Math.abs(pose.x)).toBeLessThanOrEqual(halfW);
      expect(Math.abs(pose.y)).toBeLessThanOrEqual(halfH);
    }
  });

  it("spreads no two cards onto the same spot", () => {
    const spots = new Set([...spreadPoses(fresh, WIDE).values()].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`));
    expect(spots.size).toBe(52);
  });

  it("reads left to right, top to bottom", () => {
    const poses = spreadPoses(fresh, WIDE);
    expect(poses.get("AS")!.x).toBeLessThan(poses.get("2S")!.x);
    expect(poses.get("AS")!.y).toBeGreaterThan(poses.get("AH")!.y);
  });
});

describe("stackPoses", () => {
  it("puts the first card on top of one pile", () => {
    const poses = stackPoses(fresh);
    expect(poses.size).toBe(52);
    expect(poses.get("AS")!.z).toBeGreaterThan(poses.get("KC")!.z);
    expect(poses.get("AS")!.x).toBe(poses.get("KC")!.x);
  });
});

describe("planMove", () => {
  it.each(cases)("plans $type within the time limit and ends on the new order", ({ type, after, meta }) => {
    const plan = planMove(type, fresh, after, meta, WIDE, false);
    expect(plan.durationMs).toBeLessThanOrEqual(MAX_MOVE_MS);
    expect(plan.stages.length).toBeGreaterThanOrEqual(2);
    for (const stage of plan.stages) expect(stage.size).toBe(52);
    expect(plan.stages.at(-1)).toEqual(spreadPoses(after, WIDE));
  });

  it("still lands on the new order when meta is missing or odd", () => {
    const odd: ShuffleAction["meta"][] = [undefined, {}, { cutIndex: 999 }, { cutIndex: "x" }];
    for (const meta of odd) {
      const plan = planMove("split", fresh, cases[0].after, meta, WIDE, false);
      for (const stage of plan.stages) expect(stage.size).toBe(52);
      expect(plan.stages.at(-1)).toEqual(spreadPoses(cases[0].after, WIDE));
    }
  });

  it("moves straight to the new order with no move type (reset) or reduced motion", () => {
    expect(planMove(null, cases[1].after, fresh, undefined, WIDE, false).stages).toHaveLength(1);
    expect(planMove("riffle", fresh, cases[1].after, cases[1].meta, WIDE, true).stages).toHaveLength(1);
  });
});
