export type SupplyStatus = "sufficient" | "order_needed" | "ordered";

export type Supply = {
  id: string;
  name: string;
  status: SupplyStatus;
  lastChangedByName: string;
  lastChangedAt: string;
};

export const STATUS_LABEL: Record<SupplyStatus, string> = {
  sufficient: "충분함",
  order_needed: "주문 필요",
  ordered: "주문 완료",
};

// 급한 상태가 위로 온다.
const STATUS_RANK: Record<SupplyStatus, number> = {
  order_needed: 0,
  ordered: 1,
  sufficient: 2,
};

export function sortSupplies(supplies: Supply[]): Supply[] {
  return [...supplies].sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      Date.parse(b.lastChangedAt) - Date.parse(a.lastChangedAt)
  );
}

type SupplyRow = {
  id: string;
  name: string;
  status: SupplyStatus;
  last_changed_by_name: string;
  last_changed_at: string;
};

export function toSupply(row: SupplyRow): Supply {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    lastChangedByName: row.last_changed_by_name,
    lastChangedAt: row.last_changed_at,
  };
}
