"use client";

import { formatTimestamp } from "@/lib/format";
import { RIFFLES_TO_MIX, type MixVerdict } from "@/lib/mix";
import type { DeckSubmissionResult } from "@/lib/types";

type ResultDialogProps = {
  result: DeckSubmissionResult;
  /** How well the deck was shuffled; decides what a "new" result may claim. */
  verdict: MixVerdict;
  onClose: () => void;
  onViewRecords: () => void;
};

function headline(isNew: boolean, wellMixed: boolean): string {
  if (!isNew) {
    return "This exact order has already appeared here.";
  }
  return wellMixed
    ? "This exact order has almost certainly never existed before."
    : "New here, but not mixed enough to call it new to the world.";
}

export function ResultDialog({ result, verdict, onClose, onViewRecords }: ResultDialogProps) {
  const tone = !result.isNew ? "result-repeat" : verdict.wellMixed ? "result-new" : "result-unmixed";

  return (
    <div className="result-overlay" role="dialog" aria-modal="true" aria-label="Shuffle result">
      <section className={`result-panel ${tone}`}>
        <button className="secondary-button result-close" onClick={onClose} type="button">
          Close
        </button>
        <p className="eyebrow">Result</p>
        <h2>{headline(result.isNew, verdict.wellMixed)}</h2>
        {result.isNew && !verdict.wellMixed ? (
          <p className="result-reason">
            <strong>
              Only {verdict.riffles} of {RIFFLES_TO_MIX} riffles and no Randomize.
            </strong>{" "}
            A lightly shuffled deck stays close to factory order, and orders like that turn up all the time.
          </p>
        ) : null}
        <div className="result-grid">
          <div>
            <span>On this site</span>
            <strong>{result.isNew ? "First time seen here" : "Seen before here"}</strong>
          </div>
          <div>
            <span>First seen</span>
            <strong>{formatTimestamp(result.firstSeenAt)}</strong>
          </div>
          <div>
            <span>Seen count</span>
            <strong>{result.seenCount}</strong>
          </div>
          <div>
            <span>Deck hash</span>
            <strong>{result.hash.slice(0, 16)}</strong>
          </div>
          {result.uniqueDeckNumber ? (
            <div>
              <span>Unique deck number</span>
              <strong>#{result.uniqueDeckNumber.toLocaleString()}</strong>
            </div>
          ) : null}
        </div>
        <div className="result-actions">
          <button className="primary-button" onClick={onViewRecords} type="button">
            View Records
          </button>
        </div>
        <p className="result-note">
          The site knows for certain whether it has seen this order. The claim about all of history is a matter of
          odds: with 8 × 10⁶⁷ possible orders, a well mixed deck repeating is effectively impossible.
        </p>
      </section>
    </div>
  );
}
