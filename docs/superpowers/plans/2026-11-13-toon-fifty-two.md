# Toon Fifty Two Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn fifty two into a 3D toon deck (the cube's look) that tells a three-chapter story about 52!, reports an honest result, and responds instantly.

**Architecture:** The Next.js app, API, database and zustand store stay. A plain three.js class (`DeckView`) draws and animates the 52 cards and follows the store; React draws only the story, controls and popups around it. Everything that needs tests (mix maths, story maths, card layout maths) is a pure module with no canvas.

**Tech Stack:** Next.js 15 (App Router), React 19, zustand, three ^0.187.0, vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-13-toon-fifty-two-design.md`

**Reference project (read-only):** `../rubix_cube` — `src/cube/skins.ts` (toon ramp, outline material), `src/cube/CubeView.ts` (easings at lines 94-100, lights at 243-255, render loop on/off at 603), `src/fx/confetti.ts`, `src/style.css` (paper/ink tokens, Archivo Black).

## Global Constraints

- Do not change `app/api/deck/route.ts`, `lib/server/*`, `prisma/*`, `lib/deck.ts`, or the request/response types in `lib/types.ts`.
- The store (`lib/store/shuffle-store.ts`) owns the deck order. The 3D view only follows it.
- Moves stay on buttons and the `A S D F` hotkeys. No drag-to-shuffle, no skin switcher, no sound, no halftone modes.
- No image files for cards; faces are drawn to a canvas at runtime.
- A move's animation lasts at most 700ms. A new move snaps the running one to its end; moves never queue.
- Render only while something moves. Device pixel ratio capped at 2.
- `prefers-reduced-motion`: cards go straight to their new places.
- Remove `framer-motion`. Add `three@^0.187.0` and `@types/three@^0.187.0`.
- Keep these strings and hooks so flows stay testable: `data-testid="shuffle-layout"`, `data-testid="records-screen"`, `data-testid="title-screen"`, "Latest move: …", "Actions logged", button names `Split` / `Riffle` / `Overhand` / `Randomize`, "Lock In This Deck", "View Records", nickname placeholder `entropy-cowboy`, title link text "Press Start".
- Work on a branch named `toon-fifty-two`. Do not push. `.DS_Store` is never staged.

## Review Focus

1. **Key mashing mid-animation** → the cards end exactly where the store says. Pinned in Task 4 (`planMove` final stage) and checked by hand in Task 5.
2. **`localStorage` blocked or throwing** (private windows) → the story opens on chapter 1 and nothing crashes. Pinned in Task 2.
3. **WebGL unavailable** → the text order list becomes visible and shuffling still works. Pinned in Task 5.
4. **An action with missing or odd `meta`** (e.g. no `cutIndex`) → the cards still move to the right order, without the fancy choreography. Pinned in Task 4.
5. **Phone-width or resized window** → all 52 cards stay inside the view. Pinned in Task 4.

---

### Task 1: Mix maths

**Files:**
- Create: `lib/mix.ts`
- Test: `tests/mix.test.ts`

**Interfaces:**
- Produces:
  - `RIFFLES_TO_MIX = 7`, `RANDOM_RISING_MEAN = 26.5`
  - `countRisingSequences(deck: DeckOrder): number`
  - `type MixVerdict = { wellMixed: boolean; riffles: number; usedRandomize: boolean }`
  - `assessMix(actions: Pick<ShuffleAction, "type">[]): MixVerdict`
  - `mixProgressLabel(verdict: MixVerdict): string`

- [ ] **Step 1: Create the branch** — `git checkout -b toon-fifty-two`

- [ ] **Step 2: Write the failing tests** in `tests/mix.test.ts`

```ts
const fresh = createCanonicalDeck();
it("scores a fresh deck 1", () => expect(countRisingSequences(fresh)).toBe(1));
it("scores a reversed deck 52", () => expect(countRisingSequences([...fresh].reverse())).toBe(52));
it("keeps any chain of cuts at 2 or below", () => {
  let deck = fresh;
  for (const cut of [20, 31, 7, 26, 45, 13]) deck = splitDeck(deck, cut).deck;
  expect(countRisingSequences(deck)).toBeLessThanOrEqual(2);
});
it("one riffle of a fresh deck scores at most 2", () =>
  expect(countRisingSequences(riffleShuffle(fresh).deck)).toBeLessThanOrEqual(2));

const log = (...types: ShuffleActionType[]) => types.map((type) => ({ type }));
it("is not well mixed after six splits", () =>
  expect(assessMix(log("split","split","split","split","split","split")))
    .toEqual({ wellMixed: false, riffles: 0, usedRandomize: false }));
it("is not well mixed after six riffles", () =>
  expect(assessMix(log(...Array(6).fill("riffle"))).wellMixed).toBe(false));
it("is well mixed after seven riffles", () =>
  expect(assessMix(log(...Array(7).fill("riffle")))).toEqual({ wellMixed: true, riffles: 7, usedRandomize: false }));
it("is well mixed after one randomize", () =>
  expect(assessMix(log("split", "randomize")).wellMixed).toBe(true));
it("is not well mixed with an empty log", () => expect(assessMix([]).wellMixed).toBe(false));

it("labels progress", () => {
  expect(mixProgressLabel(assessMix(log("riffle","riffle","riffle")))).toBe("3 of 7 riffles");
  expect(mixProgressLabel(assessMix(log("randomize")))).toBe("Fully mixed");
});
```

- [ ] **Step 3: Run** `npx vitest run tests/mix.test.ts` — Expected: FAIL, module not found.

- [ ] **Step 4: Implement `lib/mix.ts`.** Rising sequences: map each card to its index in `createCanonicalDeck()`, record each index's position in `deck`, return 1 + the number of `i` where position of `i + 1` is less than position of `i`. `mixProgressLabel` returns `"Fully mixed"` when `wellMixed`, else `` `${riffles} of 7 riffles` ``.

- [ ] **Step 5: Run** `npx vitest run tests/mix.test.ts` — Expected: PASS.

- [ ] **Step 6: Commit** — `git add lib/mix.ts tests/mix.test.ts && git commit -m "Add deck mix maths: rising sequences and verdict"`

---

### Task 2: Story data and maths

**Files:**
- Create: `lib/story.ts`
- Test: `tests/story.test.ts`

**Interfaces:**
- Produces:
  - `type Chapter = 1 | 2 | 3`
  - `FIFTY_TWO_FACTORIAL: bigint` (= `80658175170943878571660636856403766975289505440883277824000000000000n`)
  - `orderingsAfter(cardsDealt: number): bigint` — product of the first `cardsDealt` factors of 52 × 51 × …; clamps to 0..52
  - `formatBig(value: bigint): string` — comma-grouped digits
  - `DEMO_SCRIPT: ShuffleActionType[]` = one `"split"` then seven `"riffle"`
  - `DEAL_INTERVAL_MS = 120`, `DEMO_STEP_MS = 1100`
  - `CHAPTERS: Record<Chapter, { title: string; body: string[] }>`
  - `readStorySeen(): boolean`, `markStorySeen(): void` — `localStorage` key `fiftytwo.storySeen`, value `"1"`

- [ ] **Step 1: Write the failing tests** in `tests/story.test.ts`

```ts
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
    "80,658,175,170,943,878,571,660,636,856,403,766,975,289,505,440,883,277,824,000,000,000,000");
});
it("scripts a cut then seven riffles", () => {
  expect(DEMO_SCRIPT[0]).toBe("split");
  expect(DEMO_SCRIPT.filter((t) => t === "riffle")).toHaveLength(7);
});
it("remembers the story was seen", () => {
  localStorage.clear();
  expect(readStorySeen()).toBe(false);
  markStorySeen();
  expect(readStorySeen()).toBe(true);
});
it("survives blocked storage", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(readStorySeen()).toBe(false);
  expect(() => markStorySeen()).not.toThrow();
});
it("keeps every chapter short", () => {
  for (const c of [1, 2, 3] as const) expect(CHAPTERS[c].body.length).toBeLessThanOrEqual(3);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/story.test.ts` — Expected: FAIL, module not found.

- [ ] **Step 3: Implement `lib/story.ts`.** Chapter copy (each `body` entry is one short sentence or two; edit for voice, keep the facts):
  - 1, "The number": the count of ways to order a deck is 52 × 51 × 50 … × 1; the result is about 8 followed by 67 zeros; if all ~117 billion people who ever lived had shuffled once a second since the Big Bang, they would have made about 5 × 10^28 shuffles, not a dent.
  - 2, "Why shuffling matters": a new deck comes in a known order and a cut only rotates it; riffles are what mix it, and it takes about 7 (Bayer and Diaconis, 1992); overhand mixes far more slowly.
  - 3, "Your deck": shuffle with the four moves, lock it in, and find out whether this exact order has been seen here before.

- [ ] **Step 4: Run** `npx vitest run tests/story.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit** — `git add lib/story.ts tests/story.test.ts && git commit -m "Add story chapters and 52! maths"`

---

### Task 3: Story flow, honest result and meter (in the DOM, before any 3D)

After this task the app tells the story and the truth with the old card grid still on screen.

**Files:**
- Create: `components/story-panel.tsx`, `components/mix-meter.tsx`, `components/order-list.tsx`, `components/shuffle-timer.tsx`, `components/use-demo-deck.ts`
- Modify: `components/shuffle-experience.tsx`, `components/shuffle-stage.tsx`, `components/result-dialog.tsx`
- Test: `tests/shuffle-experience.test.tsx` (update), `tests/story-flow.test.tsx` (new)

**Interfaces:**
- Consumes: Task 1 and Task 2 exports.
- Produces:
  - `ShuffleExperience` gains prop `initialChapter?: Chapter`. Chapter state is `null` until a mount effect resolves it to `initialChapter ?? (readStorySeen() ? 3 : 1)`; while `null` the story area renders nothing. Entering chapter 3 calls `markStorySeen()`.
  - `StoryPanel({ chapter, onChapter, dealt, demoDeck, demoActions, onReplay })` — chapters 1 and 2 only. Buttons: "Back", "Next", "Skip to shuffling" (always present), and in chapter 2 "Replay". Chapter 1 shows `formatBig(orderingsAfter(dealt))` in an element with `data-testid="orderings-count"`.
  - `useDemoDeck(chapter: Chapter | null, reducedMotion: boolean): { dealt: number; deck: DeckOrder; actions: ShuffleAction[]; replay: () => void }` — chapter 1: `dealt` climbs 0→52, one per `DEAL_INTERVAL_MS` (52 at once under reduced motion). Chapter 2: starts from `createCanonicalDeck()` and applies `DEMO_SCRIPT` with `applyShuffleAction`, one step per `DEMO_STEP_MS`. Timers are cleared on chapter change and unmount.
  - `MixMeter({ deck, actions })` — shows `countRisingSequences(deck)` in `data-testid="rising-count"`, a marker for the random zone at 26.5, and `mixProgressLabel(assessMix(actions))` in `data-testid="mix-progress"`.
  - `OrderList({ deck, visible })` — `<ol data-testid="order-list">` of `formatCard` labels; class `sr-only` unless `visible`.
  - `ShuffleTimer({ startedAt, running })` — owns the 500ms tick and renders only `formatDuration`. `ShuffleStage` no longer holds `now` state; it computes `durationMs` at submit time and gets lock-in eligibility from a callback `onEligible(eligible: boolean)` that `ShuffleTimer` fires when the 5-second mark is crossed.
  - `ResultDialog` gains prop `verdict: MixVerdict`.
  - A header control "How it works" in chapter 3 that returns to chapter 1.

- [ ] **Step 1: Update `tests/shuffle-experience.test.tsx`.** Pass `initialChapter={3}` to every render. Replace the `/full 52-card order/i` assertion with `expect(screen.getByTestId("order-list").children).toHaveLength(52)`. In the submit test, replace the "likely never existed" assertion with `expect(screen.getByText(/not mixed enough to call it new to the world/i)).toBeInTheDocument()` and `expect(screen.getByText(/only 0 of 7 riffles and no randomize/i)).toBeInTheDocument()`.

- [ ] **Step 2: Write `tests/story-flow.test.tsx`** (clear `localStorage` in `beforeEach`; fake timers where noted)

```tsx
it("opens a first visit on chapter 1 and counts up to 52!", async () => {
  vi.useFakeTimers();
  render(<ShuffleExperience submitDeck={vi.fn()} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(52 * 120 + 200); });
  expect(screen.getByTestId("orderings-count")).toHaveTextContent(
    "80,658,175,170,943,878,571,660,636,856,403,766,975,289,505,440,883,277,824,000,000,000,000");
});
it("walks Next to chapter 2, then to shuffling", async () => {
  render(<ShuffleExperience submitDeck={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  expect(screen.getByText("Why shuffling matters")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByTestId("shuffle-layout")).toBeInTheDocument();
});
it("skips straight to shuffling and remembers it", async () => {
  const first = render(<ShuffleExperience submitDeck={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: /skip to shuffling/i }));
  expect(screen.getByTestId("shuffle-layout")).toBeInTheDocument();
  first.unmount();
  render(<ShuffleExperience submitDeck={vi.fn()} />);
  expect(await screen.findByTestId("shuffle-layout")).toBeInTheDocument();
});
it("ignores shuffle hotkeys during the story", async () => {
  render(<ShuffleExperience submitDeck={vi.fn()} />);
  await screen.findByRole("button", { name: "Next" });
  fireEvent.keyDown(window, { key: "s" });
  fireEvent.click(screen.getByRole("button", { name: /skip to shuffling/i }));
  expect(screen.getByText("Actions logged").nextElementSibling).toHaveTextContent("0");
});
it("plays the chapter 2 demo to seven riffles without touching the visitor's deck", async () => {
  vi.useFakeTimers();
  render(<ShuffleExperience submitDeck={vi.fn()} initialChapter={2} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(8 * 1100 + 200); });
  expect(screen.getByTestId("mix-progress")).toHaveTextContent("Fully mixed");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Actions logged").nextElementSibling).toHaveTextContent("0");
  expect(screen.getByTestId("rising-count")).toHaveTextContent("1");
});
it("shows riffle progress while shuffling", () => {
  render(<ShuffleExperience submitDeck={vi.fn()} initialChapter={3} />);
  fireEvent.keyDown(window, { key: "s" });
  fireEvent.keyDown(window, { key: "s" });
  expect(screen.getByTestId("mix-progress")).toHaveTextContent("2 of 7 riffles");
});
it("returns to the story from How it works", () => {
  render(<ShuffleExperience submitDeck={vi.fn()} initialChapter={3} />);
  fireEvent.click(screen.getByRole("button", { name: /how it works/i }));
  expect(screen.getByText("The number")).toBeInTheDocument();
});
```

Add three `ResultDialog` tests rendering it directly with a fixed `result`:
- `isNew: true`, verdict `{ wellMixed: true, riffles: 7, usedRandomize: false }` → heading "This exact order has almost certainly never existed before."
- `isNew: true`, verdict `{ wellMixed: false, riffles: 3, usedRandomize: false }` → heading "New here, but not mixed enough to call it new to the world." and text "Only 3 of 7 riffles and no Randomize."
- `isNew: false`, either verdict → heading "This exact order has already appeared here."

- [ ] **Step 3: Run** `npx vitest run` — Expected: the updated and new component tests FAIL; Task 1, 2 and server tests PASS.

- [ ] **Step 4: Implement** the files above to the Interfaces. `ShuffleExperience` computes `verdict = assessMix(actions)` from the store and passes it to `ResultDialog`. Hotkeys in `ShuffleStage` only exist while it is mounted, and it is mounted only in chapter 3. The old `motion.div` grid stays for now, fed by the visitor's deck.

- [ ] **Step 5: Run** `npx vitest run` — Expected: all PASS. Run `npm run lint` — Expected: clean.

- [ ] **Step 6: Commit** — `git add components tests && git commit -m "Add three-chapter story, mix meter and honest result"`

---

### Task 4: Card layout maths

**Files:**
- Create: `components/deck/layout.ts`
- Test: `tests/deck-layout.test.ts`

**Interfaces:**
- Produces:
  - `type CardPose = { x: number; y: number; z: number; rotX: number; rotY: number; rotZ: number }`
  - `MAX_MOVE_MS = 700`
  - `viewBounds(aspect: number): { halfW: number; halfH: number }` — the world-space box the camera frames; `halfW = 5` when `aspect >= 1`, else `halfH = 5`, the other derived from `aspect`
  - `spreadPoses(order: DeckOrder, aspect: number): Map<CardId, CardPose>` — the readable resting layout: 13 columns × 4 rows when `aspect >= 1`, 7 columns × 8 rows otherwise, reading order left-to-right, top-to-bottom, scaled to fit `viewBounds`
  - `stackPoses(order: DeckOrder): Map<CardId, CardPose>` — one squared pile, first card on top
  - `type MovePlan = { durationMs: number; stages: Map<CardId, CardPose>[] }`
  - `planMove(type: ShuffleActionType | null, before: DeckOrder, after: DeckOrder, meta: ShuffleAction["meta"] | undefined, aspect: number, reducedMotion: boolean): MovePlan` — stages the view tweens through in order; the last stage is always `spreadPoses(after, aspect)`

- [ ] **Step 1: Write the failing tests** in `tests/deck-layout.test.ts`

```ts
const fresh = createCanonicalDeck();
const cases = (["split", "riffle", "overhand", "randomize"] as const).map((type) => {
  const { deck, action } = applyShuffleAction(fresh, type);
  return { type, after: deck, meta: action.meta };
});

it.each([16 / 9, 1, 9 / 19.5])("keeps all 52 cards inside the view at aspect %s", (aspect) => {
  const { halfW, halfH } = viewBounds(aspect);
  const poses = spreadPoses(fresh, aspect);
  expect(poses.size).toBe(52);
  for (const p of poses.values()) {
    expect(Math.abs(p.x)).toBeLessThanOrEqual(halfW);
    expect(Math.abs(p.y)).toBeLessThanOrEqual(halfH);
  }
});
it("spreads no two cards onto the same spot", () => {
  const spots = new Set([...spreadPoses(fresh, 16 / 9).values()].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`));
  expect(spots.size).toBe(52);
});
it.each(cases)("plans $type within the time limit and ends on the new order", ({ type, after, meta }) => {
  const plan = planMove(type, fresh, after, meta, 16 / 9, false);
  expect(plan.durationMs).toBeLessThanOrEqual(MAX_MOVE_MS);
  expect(plan.stages.length).toBeGreaterThanOrEqual(2);
  for (const stage of plan.stages) expect(stage.size).toBe(52);
  expect(plan.stages.at(-1)).toEqual(spreadPoses(after, 16 / 9));
});
it("still lands on the new order when meta is missing or odd", () => {
  for (const meta of [undefined, {}, { cutIndex: 999 }, { cutIndex: "x" }]) {
    const plan = planMove("split", fresh, cases[0].after, meta, 16 / 9, false);
    expect(plan.stages.at(-1)).toEqual(spreadPoses(cases[0].after, 16 / 9));
  }
});
it("moves straight to the new order with no move type (reset) or reduced motion", () => {
  expect(planMove(null, cases[1].after, fresh, undefined, 16 / 9, false).stages).toHaveLength(1);
  expect(planMove("riffle", fresh, cases[1].after, cases[1].meta, 16 / 9, true).stages).toHaveLength(1);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/deck-layout.test.ts` — Expected: FAIL, module not found.

- [ ] **Step 3: Implement `components/deck/layout.ts`.** Choreography per move, each as gather → play → spread: split lifts the top `cutIndex` cards as a packet and sets them under the rest; riffle splits at `cutIndex` into two side-by-side piles tilted toward each other, then interleaves into one pile in `after` order; overhand slides packets off the top into a second pile; randomize scatters cards to seeded positions inside the view, then regathers. When `meta` lacks a usable integer `cutIndex` in 1..51, use the plain plan: stack of `after`, then spread. No three.js import in this file.

- [ ] **Step 4: Run** `npx vitest run tests/deck-layout.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit** — `git add components/deck/layout.ts tests/deck-layout.test.ts && git commit -m "Add pure card layout and move planning"`

---

### Task 5: The 3D toon deck

**Files:**
- Create: `components/deck/toon.ts`, `components/deck/card-atlas.ts`, `components/deck/deck-view.ts`, `components/deck/deck-canvas.tsx`
- Modify: `components/shuffle-experience.tsx`, `components/shuffle-stage.tsx` (delete the `motion.div` grid and the `framer-motion` import), `package.json`, `vitest.setup.ts`
- Test: `tests/deck-canvas.test.tsx`

**Interfaces:**
- Consumes: `planMove`, `spreadPoses`, `MovePlan` (Task 4); `OrderList` (Task 3).
- Produces:
  - `toon.ts`: `INK = 0x191611`, `toonRamp(): THREE.DataTexture` (bands 90 / 175 / 255, nearest filter), `outlineMaterial`, `easeInOutBack(t, c1 = 1.1)`, `easeInOutCubic(t)` — copied from the reference project.
  - `card-atlas.ts`: `createCardAtlas(): { texture: THREE.CanvasTexture; uv(card: CardId | "back"): { u0: number; v0: number; u1: number; v1: number } }` — one 2D canvas, 53 cells, rank and suit drawn large; hearts and diamonds `#ff3f3a`, spades and clubs ink.
  - `deck-view.ts`: `class DeckView` with `constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean })` (throws if WebGL is unavailable), `setOrder(order: DeckOrder, action?: ShuffleAction): void`, `setDealt(count: number): void` (cards beyond `count` wait in a pile off to the side; default 52), `celebrate(): void`, `resize(): void`, `dispose(): void`.
  - `deck-canvas.tsx`: `DeckCanvas({ order, lastAction, dealt, celebrate, onUnavailable }: { order: DeckOrder; lastAction?: ShuffleAction; dealt?: number; celebrate?: boolean; onUnavailable: () => void })`.

- [ ] **Step 1: Swap dependencies** — `npm install three@^0.187.0 && npm install -D @types/three@^0.187.0 && npm uninstall framer-motion`

- [ ] **Step 2: Write the failing test** `tests/deck-canvas.test.tsx`

```tsx
it("reports WebGL as unavailable instead of crashing", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const onUnavailable = vi.fn();
  render(<DeckCanvas order={createCanonicalDeck()} onUnavailable={onUnavailable} />);
  await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
});
```

and in `tests/story-flow.test.tsx`, one test that mocks `@/components/deck/deck-canvas` with a component that calls `onUnavailable` in an effect, renders `<ShuffleExperience initialChapter={3} />`, and expects `screen.getByTestId("order-list")` not to have class `sr-only`, then clicks `Split` and expects "Latest move: Split".

In `vitest.setup.ts`, add a default `vi.mock("@/components/deck/deck-canvas", () => ({ DeckCanvas: () => null }))` so other component tests never touch WebGL; `tests/deck-canvas.test.tsx` opts out with `vi.unmock`.

- [ ] **Step 3: Run** `npx vitest run` — Expected: the two new tests FAIL.

- [ ] **Step 4: Implement `toon.ts` and `card-atlas.ts`** to the Interfaces.

- [ ] **Step 5: Implement `DeckView`.**
  - Scene as in the reference: paper-coloured ground, one directional key light with a soft shadow, one hemisphere light, `setPixelRatio(Math.min(devicePixelRatio, 2))`.
  - 52 thin card meshes with `MeshToonMaterial` + the ramp, the atlas texture on the face and back, and an inverted-hull outline child (`outlineMaterial`, scaled slightly) per card.
  - `setOrder`: if a plan is running, snap every card to that plan's last stage first. Then `planMove(action?.type ?? null, previousOrder, order, action?.meta, aspect, reducedMotion)` and tween through its stages over `durationMs` with `easeInOutBack`.
  - Render loop runs only while a plan, a deal, an orbit drag or confetti is active (`setAnimationLoop(null)` otherwise).
  - Orbit: dragging on the canvas rotates the deck group (free yaw, pitch clamped to ±70°); double-click eases it back to upright.
  - `resize()` recomputes aspect and snaps cards to `spreadPoses` for the current order.
  - `celebrate()`: a confetti burst ported from the reference `src/fx/confetti.ts`, using a `MeshToonMaterial`.
  - `dispose()` stops the loop, removes listeners, and disposes geometries, materials, the atlas and the renderer.

- [ ] **Step 6: Implement `DeckCanvas`** (client component). On mount: if `canvas.getContext("webgl2")` is null, or `new DeckView` throws, call `onUnavailable()` once and render nothing further. Otherwise keep the view in a ref, call `setOrder(order, lastAction)` when `order` changes, `setDealt` when `dealt` changes, `celebrate()` when `celebrate` turns true, `resize()` from a `ResizeObserver`, and `dispose()` on unmount. Read `prefers-reduced-motion` once at mount.

- [ ] **Step 7: Wire it in.** In `ShuffleExperience`, load `DeckCanvas` with `next/dynamic` (`ssr: false`) and render it as the stage for all three chapters: chapter 1 gets the canonical deck and `dealt`; chapter 2 the demo deck and its last action; chapter 3 the store's deck and `actions.at(-1)`. `celebrate` is true while the result popup shows a new, well-mixed deck. `OrderList` gets `visible` when `onUnavailable` has fired. Delete the old grid.

- [ ] **Step 8: Run** `npx vitest run && npm run lint && npm run build` — Expected: all PASS, build succeeds, and `grep -r framer-motion app components lib package.json` prints nothing.

- [ ] **Step 9: Check in the browser** — `npm run dev`, open `http://localhost:3000/52`. Confirm: all four moves animate and finish in under a second; holding down `S` then `A` never leaves cards out of order compared with the text list (inspect `[data-testid=order-list]`); dragging orbits and double-click resets; the chapter 1 deal and chapter 2 demo play; no console errors; with the page idle, the Performance panel shows no ongoing frames.

- [ ] **Step 10: Commit** — `git add -A ':!.DS_Store' && git commit -m "Replace the card grid with a three.js toon deck"`

---

### Task 6: Toon identity for the pages

**Files:**
- Modify: `app/globals.css` (rewrite), `app/layout.tsx`, `components/title-screen.tsx`, `components/records-screen.tsx`, `components/result-dialog.tsx`, `components/story-panel.tsx`, `components/shuffle-stage.tsx`, `components/mix-meter.tsx`

**Interfaces:**
- Consumes: the components from Tasks 3 and 5. No behaviour or test-facing string changes.

- [ ] **Step 1: Load the `frontend-design:frontend-design` skill** and follow it for this task.

- [ ] **Step 2: Fonts and tokens.** In `app/layout.tsx` replace `Press_Start_2P` and `VT323` with `Archivo_Black` (variable `--font-display`); labels use a `"Courier New", Courier, monospace` stack. In `globals.css` define the paper/ink tokens from the reference `src/style.css` plus the toon accents `#ff3f3a`, `#22cc66`, `#ffd600`, `#ff8c1a`, `#2d7dff`. Remove the `border-radius: 0 !important` reset, the grid background, the CRT overlay and the flicker and blink animations. Add `.sr-only`.

- [ ] **Step 3: Layout.** The deck canvas is the stage. Wide screens: story or controls in a side column. Under 800px: canvas on top at roughly half the viewport height, panel below, page scrolls. Buttons and panels get thick ink borders and a hard offset shadow; press states shift the element onto its shadow.

- [ ] **Step 4: Restyle** the title screen (plain CSS, no canvas), records list, result popup and mix meter in the same identity. The meter is a horizontal track from 1 to 52 with the random zone marked at 26.5 and a marker for the current count.

- [ ] **Step 5: Run** `npx vitest run && npm run lint && npm run build` — Expected: all PASS.

- [ ] **Step 6: Check in the browser** at 1440px and 390px wide: `/`, each chapter, a full shuffle → lock in → result → records. Then with "Emulate CSS prefers-reduced-motion: reduce" on (cards move without choreography, the deal shows 52! at once), and with WebGL disabled (text list visible, shuffling and lock-in still work). No horizontal scroll at 390px.

- [ ] **Step 7: Commit** — `git add -A ':!.DS_Store' && git commit -m "Restyle fifty two in the cube's toon identity"`

---

### Task 7: Final check

- [ ] **Step 1: Run** `npx vitest run && npm run lint && npm run build` — Expected: all PASS.
- [ ] **Step 2: Confirm nothing off-limits changed** — `git diff main --stat -- app/api lib/server prisma lib/deck.ts lib/types.ts` prints nothing.
- [ ] **Step 3: Confirm no secrets or personal data are staged** — `git diff main --name-only` lists only source, tests, docs, `package.json` and `package-lock.json`; no `.env*`.
- [ ] **Step 4: Report** what was built, what was checked in the browser, and anything that did not pass. Do not push or deploy.
