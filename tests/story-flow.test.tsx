import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ResultDialog } from "@/components/result-dialog";
import { ShuffleExperience } from "@/components/shuffle-experience";
import { DEMO_STEP_MS } from "@/lib/story";
import type { DeckSubmissionResult } from "@/lib/types";

import { webgl } from "./helpers/deck-canvas-mock";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  webgl.available = true;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("story flow", () => {
  it("opens a first visit on chapter 1 and counts up to 52!", async () => {
    vi.useFakeTimers();
    render(<ShuffleExperience submitDeck={vi.fn()} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(52 * 120 + 200);
    });
    expect(screen.getByTestId("orderings-count")).toHaveTextContent(
      "80,658,175,170,943,878,571,660,636,856,403,766,975,289,505,440,883,277,824,000,000,000,000",
    );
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
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8 * DEMO_STEP_MS + 200);
    });
    expect(screen.getByTestId("mix-progress")).toHaveTextContent("Fully mixed");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Actions logged").nextElementSibling).toHaveTextContent("0");
    expect(screen.getByTestId("rising-count")).toHaveTextContent(/^1$/);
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
});

describe("moves during lock-in", () => {
  it("judges the deck that was submitted, not one shuffled while the request was in flight", async () => {
    vi.useFakeTimers();
    let respond: (value: DeckSubmissionResult) => void = () => undefined;
    const submitDeck = vi.fn(
      () =>
        new Promise<DeckSubmissionResult>((resolve) => {
          respond = resolve;
        }),
    );
    render(<ShuffleExperience submitDeck={submitDeck} initialChapter={3} />);

    for (let riffle = 0; riffle < 6; riffle += 1) fireEvent.keyDown(window, { key: "s" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    fireEvent.click(screen.getByRole("button", { name: /lock in this deck/i }));

    // A seventh riffle lands before the server answers.
    fireEvent.keyDown(window, { key: "s" });
    fireEvent.click(screen.getByRole("button", { name: /^Riffle/i }));
    await act(async () => {
      respond({
        isNew: true,
        hash: "abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd",
        firstSeenAt: "2026-04-14T12:00:00.000Z",
        seenCount: 1,
        uniqueDeckNumber: 7,
      });
    });

    expect(screen.getByText("Only 6 of 7 riffles and no Randomize.")).toBeInTheDocument();
    expect(screen.getByText("Actions logged").nextElementSibling).toHaveTextContent("6");
  });
});

describe("without WebGL", () => {
  it("shows the order as text and still shuffles", async () => {
    webgl.available = false;
    render(<ShuffleExperience submitDeck={vi.fn()} initialChapter={3} />);
    await waitFor(() => expect(screen.getByTestId("order-list")).not.toHaveClass("sr-only"));
    fireEvent.click(screen.getByRole("button", { name: /^Split/i }));
    expect(screen.getByText(/latest move: split/i)).toBeInTheDocument();
  });

  it("keeps the text order for screen readers only when the 3D deck is up", async () => {
    render(<ShuffleExperience submitDeck={vi.fn()} initialChapter={3} />);
    expect(screen.getByTestId("order-list")).toHaveClass("sr-only");
  });
});

describe("ResultDialog", () => {
  const result = (isNew: boolean): DeckSubmissionResult => ({
    isNew,
    hash: "abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd",
    firstSeenAt: "2026-04-14T12:00:00.000Z",
    seenCount: isNew ? 1 : 2,
    uniqueDeckNumber: isNew ? 42 : undefined,
  });
  const mixed = { wellMixed: true, riffles: 7, usedRandomize: false };
  const unmixed = { wellMixed: false, riffles: 3, usedRandomize: false };
  const show = (isNew: boolean, verdict: typeof mixed) =>
    render(<ResultDialog result={result(isNew)} verdict={verdict} onClose={vi.fn()} onViewRecords={vi.fn()} />);

  it("claims a first-ever order only for a new, well mixed deck", () => {
    show(true, mixed);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "This exact order has almost certainly never existed before.",
    );
  });

  it("says why a new but barely shuffled deck gets no such claim", () => {
    show(true, unmixed);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "New here, but not mixed enough to call it new to the world.",
    );
    expect(screen.getByText("Only 3 of 7 riffles and no Randomize.")).toBeInTheDocument();
  });

  it.each([mixed, unmixed])("reports a repeat whatever the mix", (verdict) => {
    show(false, verdict);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "This exact order has already appeared here.",
    );
  });
});
