import { assessMix, countRisingSequences, mixProgressLabel, RANDOM_RISING_MEAN } from "@/lib/mix";
import type { DeckOrder, ShuffleAction } from "@/lib/types";

type MixMeterProps = {
  deck: DeckOrder;
  actions: Pick<ShuffleAction, "type">[];
};

// Where a random deck usually lands: the mean, give or take two standard deviations.
const ZONE_FROM = 22;
const ZONE_TO = 31;
const percent = (value: number) => `${((value - 1) / 51) * 100}%`;

export function MixMeter({ deck, actions }: MixMeterProps) {
  const rising = countRisingSequences(deck);
  const verdict = assessMix(actions);

  return (
    <div className="mix-meter">
      <div className="meter-head">
        <span>How mixed</span>
        <strong className={verdict.wellMixed ? "meter-done" : undefined} data-testid="mix-progress">
          {mixProgressLabel(verdict)}
        </strong>
      </div>
      <div
        aria-label={`Factory order is broken into ${rising} ${rising === 1 ? "piece" : "pieces"}. A random deck averages ${RANDOM_RISING_MEAN}.`}
        className="meter-track"
        role="img"
      >
        <span className="meter-zone" style={{ left: percent(ZONE_FROM), right: `calc(100% - ${percent(ZONE_TO)})` }} />
        <span className="meter-marker" style={{ left: percent(rising) }} />
      </div>
      <p className="meter-caption">
        <span>Factory order is broken into </span>
        <strong data-testid="rising-count">{rising}</strong>
        <span> {rising === 1 ? "piece" : "pieces"}. A random deck has about 26.</span>
      </p>
    </div>
  );
}
