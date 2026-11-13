import { formatCard } from "@/lib/format";
import type { DeckOrder } from "@/lib/types";

type OrderListProps = {
  deck: DeckOrder;
  /** Shown on screen when there is no 3D deck; always there for screen readers. */
  visible: boolean;
};

export function OrderList({ deck, visible }: OrderListProps) {
  return (
    <ol
      aria-label="Deck order, top card first"
      className={visible ? "order-list" : "order-list sr-only"}
      data-testid="order-list"
    >
      {deck.map((card) => (
        <li key={card} className={`suit-${card.slice(-1).toLowerCase()}`}>
          {formatCard(card)}
        </li>
      ))}
    </ol>
  );
}
