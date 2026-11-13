# Toon fifty two: design

Date: 2026-11-13

## Intent

Fifty two lets you shuffle a deck and find out whether that exact order has been
seen before. Three things are wrong with it today:

1. **It looks dated next to the cube.** The owner loves the toon skin on
   `rubix_cube` (flat colour bands, fat ink outlines, bouncy motion) and wants
   fifty two to have that look, in 3D.
2. **It doesn't explain itself.** The whole explanation is one tagline on the
   title screen and one note in the result popup. People don't feel how big 52!
   is, don't know why they're shuffling, and aren't told that the claim only
   holds for a deck that is actually mixed.
3. **It feels slow.** The page loads fine (prerendered, CDN cache HIT). The lag
   is in the browser: every shuffle springs all 52 cards with a per-card stagger
   (the last card starts about 0.6s late), and the whole board re-renders every
   500ms to tick the timer.

The outcome: a toon 3D fifty two that tells a short story (the number, how
shuffling mixes a deck, your own deck and its result) and responds instantly.

## Decided with the owner

- **Toon 3D replaces the pixel-arcade look entirely.** No skin toggle.
- **The explanation is a three-part story:** how big 52! is, why shuffling
  matters, then your own deck and its result.
- **Approach A:** keep the Next.js app and put a plain three.js scene in it.

## Goals

- The deck is a 3D toon object: 3-band toon shading, ink outlines, overshoot
  easing, in the same family as the cube's toon skin.
- A first-time visitor comes away understanding the size of 52!, what the site
  does with their deck, and why a deck has to be well mixed for the claim to hold.
- A shuffle feels instant, and mashing the hotkeys never backs up.
- The result tells the truth about the deck that was submitted.

## Non-goals

- A skin switcher, or keeping the pixel look anywhere.
- Drag or gesture shuffling. Moves stay on buttons and the `A S D F` hotkeys.
- Any change to the API, database schema, hashing, submission rules
  (6 actions, 5 seconds) or the four move types.
- Cheat-proofing. The action log is client-supplied today and stays that way.
- Sound, the cube's halftone screen modes, or sharing links.

## Anti-goals

- Feeling slower than today in any interaction.
- An explanation that is a wall of text, or that a returning visitor has to
  click through again before they can shuffle.
- Telling someone their deck has "never existed in human history" when it is a
  barely shuffled factory deck.

## Constraints

- `app/api/deck/route.ts`, `lib/server/*`, `prisma/*` and the request/response
  types in `lib/types.ts` are not changed.
- The existing deck logic in `lib/deck.ts` and the store in
  `lib/store/shuffle-store.ts` stay the source of truth. The 3D view follows the
  store; it never owns the order.
- jsdom has no WebGL, so everything that needs testing must be reachable without
  a canvas (see Testing).
- No image downloads for cards. Faces are drawn at runtime.

## Approaches considered

- **A. Next.js + plain three.js (picked).** One scene class owns the deck, the
  way `rubix_cube/src/cube/CubeView.ts` owns the cube; React draws only the
  panels around it. Keeps the backend and tests, lifts the cube's toon code
  almost directly, and removes the React re-render cost from the cards.
- **B. Next.js + react-three-fiber.** Tidier fit with the React code, but 52
  animated cards as React components risks the same re-render lag, and the cube
  code would have to be rewritten rather than lifted.
- **C. Rebuild as a Vite app like the cube.** Lightest page, but it discards a
  working backend for no visible gain, since loading is not the slow part.

The owner picked A.

## The design

### Pages

- `/` stays the title screen, restyled in toon with plain CSS (no WebGL), so it
  is instant. Its button still goes to `/52`. *(my call: least change, and the
  shared link `/52` keeps working)*
- `/52` is the experience: the 3D deck stage with the story and controls
  around it. Records and the result popup stay where they are, restyled.

### The story

A panel beside the deck (to the side on wide screens, below the deck on
phones) with three short chapters. The deck in the scene acts each one out.
Each chapter is a few sentences, not paragraphs. *(layout and exact copy: my
call / builder's)*

1. **The number.** The deck deals out one card at a time while a running
   count of possible orders multiplies: 52, then 52 × 51, then 52 × 51 × 50,
   down to the full number:
   80,658,175,170,943,878,571,660,636,856,403,766,975,289,505,440,883,277,824,000,000,000,000
   (about 8 followed by 67 zeros). One comparison to make it land, for example:
   if everyone who ever lived (about 117 billion people) had shuffled once a
   second since the Big Bang (about 4.35 × 10^17 seconds), that is about
   5 × 10^28 shuffles, which is nowhere near a dent.
2. **Why shuffling matters.** A demo deck starts in factory order. A cut
   barely changes it; riffles mix it. A "how mixed" meter (below) climbs as the
   demo plays, and the chapter states the rule of thumb: about 7 riffles to
   mix a deck (Bayer and Diaconis, 1992). Overhand mixes far more slowly.
3. **Your deck.** The live deck, the four moves, the same meter running on the
   visitor's own shuffle, nickname, lock in, result.

Rules:

- In chapters 1 and 2 the demo plays on entry and the `A S D F` hotkeys do
  nothing. *(my call)*
- Chapter 3 shows progress toward the verdict next to the meter (for example
  "3 of 7 riffles"), so nobody is surprised by the result. *(my call)*
- Chapters 1 and 2 use a demo deck. It is separate from the visitor's deck,
  is not logged and cannot be submitted.
- There is always a visible "skip to shuffling" control.
- Once someone has reached chapter 3, later visits open on chapter 3
  (remembered in `localStorage`, read defensively). The story stays reachable
  from a "How it works" control. *(my call)*

### How mixed is this deck?

Two things, kept separate on purpose:

- **The meter (illustration).** Rising sequences relative to factory order:
  label each card by its factory position, then count 1 plus the number of
  times card *i + 1* sits above card *i* in the deck. A fresh deck scores 1, a
  cut deck 2, each riffle at most doubles it, and a random deck averages 26.5.
  The meter shows this number against the "random" zone around 26.
  It is a picture, not a proof: a fully reversed deck scores 52, and overhand
  inflates it without really mixing.
- **The verdict (what the result says).** Decided from the action log, because
  the meter can be fooled. A deck counts as **well mixed** if the log contains
  at least one `randomize` (a uniform shuffle) or at least 7 `riffle` moves.
  *(my call: simple, explainable in one sentence, matches chapter 2)*

Both are pure functions in a new shared module (for example `lib/mix.ts`).

### The result

The server response is unchanged. The popup combines it with the verdict:

| Server says | Verdict | Headline says |
|---|---|---|
| New here | Well mixed | This order has almost certainly never existed before. |
| New here | Not well mixed | New to this site, but not mixed enough to say it is new to the world, and why (for example "only 3 riffles; it takes about 7"). |
| Seen before | either | Already seen here, with the existing first-seen and count details. |

A deck that is not well mixed can still be locked in, exactly as today; only
the wording changes. The "new and well mixed" case gets a celebration (the
cube's `src/fx/confetti.ts` is a model). *(celebration details: builder's)*

### The 3D deck

- **One class owns the scene** (for example `components/deck/deck-view.ts`):
  renderer, camera, lights, 52 card meshes and the animation of moves. A thin
  client component mounts it, feeds it the order and the latest action from the
  store, and disposes it on unmount.
- **Loaded after first paint.** The component is brought in with
  `next/dynamic` and `ssr: false`, so the text and controls appear before
  three.js arrives.
- **Toon look, lifted from the cube** (`rubix_cube/src/cube/skins.ts`):
  `MeshToonMaterial` with the three-band nearest-filtered ramp, inverted-hull
  ink outlines (`BackSide`, slightly scaled), `easeInOutBack` overshoot from
  `CubeView.ts`, one directional key light plus a hemisphere light, a soft
  shadow on a paper-coloured ground.
- **Card faces drawn at runtime** onto a 2D canvas used as a texture atlas:
  rank and suit, bold and readable, red and ink. One shared back design.
- **Resting layout: every card readable.** At rest the 52 cards are spread so
  the whole order can be read, as the grid allows today. On a move the cards
  gather, the move plays, and they spread again: a split swaps two packets, a
  riffle interleaves two halves, an overhand peels packets off the top, a
  randomize tosses and regathers. *(spread shape and choreography: builder's)*
- **Page identity matches the cube:** paper background, ink, flat punchy
  colour, Archivo Black for display type with a monospace for labels
  (`rubix_cube/src/style.css` has the tokens). *(my call)*
- **Drag to look around.** Dragging the background orbits the deck, as on the
  cube, and a double-click stands it back up. *(my call: it is a large part of
  the cube's feel)*
- **An accessible text list of the order** is always in the DOM for screen
  readers, and is what shows if WebGL is unavailable.

### Speed rules

- The store updates the moment a move is pressed. The view catches up.
- A move's animation finishes within about 700ms.
- A new move arriving mid-animation snaps the current one to its end and starts
  the new one. Moves never queue up.
- The scene renders only while something is moving; idle means no frames.
- Device pixel ratio is capped at 2.
- The timer tick re-renders only the timer readout, not the stage.
- `prefers-reduced-motion`: cards move straight to their new places without
  the gather-and-play choreography.
- `framer-motion` is removed. `three` and `@types/three` are added.

## Testing

- **Unit (new):** rising-sequence count (fresh = 1, any chain of cuts ≤ 2,
  reversed = 52); verdict rules; any pure layout maths for card targets.
- **Component (updated):** the existing `tests/shuffle-experience.test.tsx`
  and `tests/title-screen.test.tsx` flows still hold (buttons, hotkeys,
  lock-in gating, submit → result → records), with copy updated. Add: story
  navigation, skip, returning-visitor start, and the three result headlines.
  The 3D component is mocked or absent in jsdom; the text list stands in.
- **Server tests:** unchanged and still passing.
- **In the browser:** the look, the four move animations, key mashing, a phone
  width, reduced motion, and a no-WebGL fallback.

## Left to the builder

File layout, exact copy, the spread shape and move choreography, camera
framing, whether cards are separate meshes or instanced, the meter's visual
form, celebration details, and the restyling of records and the result popup
within the identity above.
