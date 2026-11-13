import { useEffect } from "react";

/** Flip to false in a test to play a browser with no WebGL. */
export const webgl = { available: true };

/** Stands in for the three.js canvas, which jsdom cannot run. */
export function DeckCanvas({ onUnavailable }: { onUnavailable: () => void }) {
  useEffect(() => {
    if (!webgl.available) {
      onUnavailable();
    }
  }, [onUnavailable]);
  return null;
}
