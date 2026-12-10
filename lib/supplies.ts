import { dueState, nextDueDate, type CycleUnit } from "@/lib/replacement";
import type { ReplacementRecord } from "@/lib/replacement-history";

export type SupplyStatus = "sufficient" | "order_needed" | "ordered";

export type Supply = {
  id: string;
  name: string;
  status: SupplyStatus;
  lastChangedByName: string;
  lastChangedAt: string;
  cycleValue: number | null;
  cycleUnit: CycleUnit | null;
  lastReplacedOn: string | null;
  records: ReplacementRecord[];
};

export const STATUS_LABEL: Record<SupplyStatus, string> = {
  sufficient: "충분함",
  order_needed: "주문 필요",
  ordered: "주문 완료",
};

export function supplyNextDue(supply: Supply): string | null {
  return nextDueDate(supply.cycleValue, supply.cycleUnit, supply.lastReplacedOn);
}

// 0: 주문 필요, 1: 아직 충분함인데 교체 임박·지남, 2: 주문 완료, 3: 나머지 충분함.
// 임박했는데 아직 아무도 주문하지 않은 항목이 이미 주문한 항목보다 먼저 보이게 한다.
function rank(supply: Supply, today: string): number {
  if (supply.status === "order_needed") return 0;
  if (supply.status === "ordered") return 2;
  return dueState(supplyNextDue(supply), today) ? 1 : 3;
}

export function sortSupplies(supplies: Supply[], today: string): Supply[] {
  return [...supplies].sort((a, b) => {
    const byRank = rank(a, today) - rank(b, today);
    if (byRank !== 0) return byRank;

    if (rank(a, today) === 1) {
      const byDue = supplyNextDue(a)!.localeCompare(supplyNextDue(b)!);
      if (byDue !== 0) return byDue;
    }
    return Date.parse(b.lastChangedAt) - Date.parse(a.lastChangedAt);
  });
}

type SupplyRow = {
  id: string;
  name: string;
  status: SupplyStatus;
  last_changed_by_name: string;
  last_changed_at: string;
  cycle_value: number | null;
  cycle_unit: CycleUnit | null;
  last_replaced_on: string | null;
};

export function toSupply(
  row: SupplyRow,
  records: ReplacementRecord[] = []
): Supply {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    lastChangedByName: row.last_changed_by_name,
    lastChangedAt: row.last_changed_at,
    cycleValue: row.cycle_value,
    cycleUnit: row.cycle_unit,
    lastReplacedOn: row.last_replaced_on,
    records,
  };
}

// 교체 임박 또는 교체 시기 지남 표시가 붙은 항목 수. 상태와 상관없이 센다.
export function countDueSupplies(supplies: Supply[], today: string): number {
  return supplies.filter((supply) => dueState(supplyNextDue(supply), today) !== null).length;
}
