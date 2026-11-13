import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// Node's own (disabled) localStorage global shadows jsdom's. Point the global
// back at the jsdom one so code under test sees a working browser storage.
declare const jsdom: { window: Window } | undefined;
if (typeof jsdom !== "undefined") {
  Object.defineProperty(globalThis, "localStorage", {
    value: jsdom.window.localStorage,
    configurable: true,
  });
}

// jsdom has no WebGL, so component tests get a stand-in for the 3D deck.
vi.mock("@/components/deck/deck-canvas", () => import("./tests/helpers/deck-canvas-mock"));
