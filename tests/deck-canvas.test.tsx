import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createCanonicalDeck } from "@/lib/deck";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DeckCanvas", () => {
  it("reports WebGL as unavailable instead of crashing", async () => {
    const { DeckCanvas } = await vi.importActual<typeof import("@/components/deck/deck-canvas")>(
      "@/components/deck/deck-canvas",
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const onUnavailable = vi.fn();
    render(<DeckCanvas order={createCanonicalDeck()} onUnavailable={onUnavailable} />);
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
  });
});
