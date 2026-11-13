"use client";

import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";

import { MixMeter } from "@/components/mix-meter";
import { ShuffleProgress, ShuffleTimer } from "@/components/shuffle-timer";
import { MIN_ACTION_COUNT } from "@/lib/deck";
import { formatActionLabel } from "@/lib/format";
import { CHAPTERS } from "@/lib/story";
import { createShuffleStore } from "@/lib/store/shuffle-store";
import type { DeckSubmissionRequest, DeckSubmissionResult, ShuffleActionType } from "@/lib/types";

const ACTIONS: { type: ShuffleActionType; title: string; description: string; hotkey: string }[] = [
  { type: "split", title: "Split", description: "Cut the deck and swap the halves.", hotkey: "a" },
  { type: "riffle", title: "Riffle", description: "Interleave two halves. This is the one that mixes.", hotkey: "s" },
  { type: "overhand", title: "Overhand", description: "Peel packets off the top into a new pile.", hotkey: "d" },
  { type: "randomize", title: "Randomize", description: "A perfect shuffle, instantly.", hotkey: "f" },
];

const HOTKEY_ACTIONS = new Map(ACTIONS.map((action) => [action.hotkey, action.type]));

type Store = ReturnType<typeof createShuffleStore>;

// While a deck is being locked in it must not change: the result that comes
// back is about the deck that was sent.
function perform(store: Store, type: ShuffleActionType) {
  if (store.getState().status === "submitting") {
    return;
  }
  store.getState().begin();
  store.getState().performAction(type);
}

type ShuffleStageProps = {
  store: Store;
  submitDeck: (payload: DeckSubmissionRequest) => Promise<DeckSubmissionResult>;
  onResult: () => void;
};

export function ShuffleStage({ store, submitDeck, onResult }: ShuffleStageProps) {
  const deck = useStore(store, (state) => state.deck);
  const actions = useStore(store, (state) => state.actions);
  const nickname = useStore(store, (state) => state.nickname);
  const startedAt = useStore(store, (state) => state.startedAt);
  const status = useStore(store, (state) => state.status);
  const error = useStore(store, (state) => state.error);
  // The clock lives in the timer components, so its tick never re-renders this panel.
  const [timeReady, setTimeReady] = useState(false);
  const handleEligible = useCallback((eligible: boolean) => setTimeReady(eligible), []);

  const actionCount = actions.length;
  const running = status !== "settled";
  const canSubmit = actionCount >= MIN_ACTION_COUNT && timeReady && status !== "submitting";
  const latestAction = actions.at(-1);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      const type = HOTKEY_ACTIONS.get(event.key.toLowerCase());
      if (!type) {
        return;
      }

      event.preventDefault();
      perform(store, type);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store]);

  async function handleSubmit() {
    try {
      store.getState().setSubmitting();

      const payload: DeckSubmissionRequest = {
        deck,
        nickname: nickname.trim() || undefined,
        actionCount,
        durationMs: startedAt ? Date.now() - startedAt : 0,
        actions,
      };

      const submissionResult = await submitDeck(payload);
      store.getState().setResult(submissionResult);
      onResult();
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "Unable to lock in this deck.";
      store.getState().setError(message);
    }
  }

  return (
    <section className="shuffle-layout" data-testid="shuffle-layout">
      <p className="eyebrow">Chapter 3 of 3</p>
      <h2>{CHAPTERS[3].title}</h2>

      <div className="actions-panel">
        {ACTIONS.map((action) => (
          <button
            key={action.type}
            className={`action-button action-${action.type}`}
            disabled={status === "submitting"}
            onClick={() => perform(store, action.type)}
            type="button"
          >
            <span>
              {action.title} <kbd className="action-key">{action.hotkey.toUpperCase()}</kbd>
            </span>
            <small>{action.description}</small>
          </button>
        ))}
      </div>

      <MixMeter actions={actions} deck={deck} />

      <div className="status-panel">
        <p className="latest-move">
          {latestAction ? `Latest move: ${formatActionLabel(latestAction.type)}` : "Latest move: Waiting for the first cut."}
        </p>
        <div className="status-metrics">
          <div>
            <span>Actions logged</span>
            <strong>{actionCount}</strong>
          </div>
          <div>
            <span>Shuffle time</span>
            <ShuffleTimer running={running} startedAt={startedAt} />
          </div>
        </div>
        <label className="nickname-field">
          <span>Optional nickname</span>
          <input
            placeholder="entropy-cowboy"
            value={nickname}
            onChange={(event) => store.getState().setNickname(event.target.value)}
          />
        </label>
        <ShuffleProgress
          actionCount={actionCount}
          onEligible={handleEligible}
          running={running}
          startedAt={startedAt}
        />
        {error ? <p className="error-copy">{error}</p> : null}
        <button className="primary-button" disabled={!canSubmit} onClick={handleSubmit} type="button">
          {status === "submitting" ? "Locking in..." : "Lock In This Deck"}
        </button>
      </div>
    </section>
  );
}
