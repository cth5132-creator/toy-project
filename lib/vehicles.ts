import {
  dueState,
  isRealDate,
  nextDueDate,
  UNITS,
  type CycleUnit,
  type DueState,
} from "@/lib/replacement";
import type { ReplacementRecord } from "@/lib/replacement-history";
import type { SupplyStatus } from "@/lib/supplies";

// 남은 거리가 이 값 이하이면 교체 임박. 날짜 기준의 7일과 짝이 되는 값이다.
export const SOON_KM = 1000;
export const MAX_MILEAGE = 9_999_999;
export const MAX_CYCLE_KM = 999_999;
export const MAX_VEHICLES = 2;

export type VehicleItem = {
  id: string;
  vehicleId: string;
  name: string;
  status: SupplyStatus;
  lastChangedByName: string;
  lastChangedAt: string;
  cycleKm: number | null;
  cycleValue: number | null;
  cycleUnit: CycleUnit | null;
  lastReplacedOn: string | null;
  lastReplacedKm: number | null;
  records: ReplacementRecord[];
};

export type Vehicle = {
  id: string;
  name: string;
  mileage: number;
  mileageUpdatedByName: string;
  mileageUpdatedAt: string;
  items: VehicleItem[];
};

export type DueInfo = {
  km: { due: number; remaining: number; state: DueState | null } | null;
  date: { due: string; state: DueState | null } | null;
  // 주기는 있는데 그 기준의 마지막 교체 기록이 아직 없다.
  kmMissing: boolean;
  dateMissing: boolean;
  // 두 기준 중 더 급한 쪽. 지남이 임박보다 우선한다.
  overall: DueState | null;
};

function kmState(remaining: number): DueState | null {
  if (remaining < 0) return "overdue";
  return remaining <= SOON_KM ? "soon" : null;
}

export function vehicleItemDue(
  item: VehicleItem,
  mileage: number,
  today: string
): DueInfo {
  let km: DueInfo["km"] = null;
  if (item.cycleKm !== null && item.lastReplacedKm !== null) {
    const due = item.lastReplacedKm + item.cycleKm;
    const remaining = due - mileage;
    km = { due, remaining, state: kmState(remaining) };
  }

  let date: DueInfo["date"] = null;
  const dueDate = nextDueDate(item.cycleValue, item.cycleUnit, item.lastReplacedOn);
  if (dueDate !== null) {
    date = { due: dueDate, state: dueState(dueDate, today) };
  }

  const states = [km?.state, date?.state];
  const overall = states.includes("overdue")
    ? "overdue"
    : states.includes("soon")
      ? "soon"
      : null;

  return {
    km,
    date,
    kmMissing: item.cycleKm !== null && item.lastReplacedKm === null,
    dateMissing: item.cycleValue !== null && item.lastReplacedOn === null,
    overall,
  };
}

// 0: 주문 필요, 1: 아직 충분함인 교체 시기 지남, 2: 같은 임박, 3: 주문 완료, 4: 나머지 충분함.
function rank(item: VehicleItem, mileage: number, today: string): number {
  if (item.status === "order_needed") return 0;
  if (item.status === "ordered") return 3;
  const { overall } = vehicleItemDue(item, mileage, today);
  if (overall === "overdue") return 1;
  return overall === "soon" ? 2 : 4;
}

export function sortVehicleItems(
  items: VehicleItem[],
  mileage: number,
  today: string
): VehicleItem[] {
  return [...items].sort((a, b) => {
    const byRank = rank(a, mileage, today) - rank(b, mileage, today);
    if (byRank !== 0) return byRank;
    return Date.parse(b.lastChangedAt) - Date.parse(a.lastChangedAt);
  });
}

export type MileageResult =
  | { ok: true; mileage: number }
  | { ok: false; error: string };

const MILEAGE_ERROR = `주행거리는 0 이상 ${MAX_MILEAGE.toLocaleString("ko-KR")} 이하의 정수로 입력해 주세요.`;

export function validateMileage(raw: string): MileageResult {
  const text = raw.trim();
  if (!/^\d+$/.test(text) || Number(text) > MAX_MILEAGE) {
    return { ok: false, error: MILEAGE_ERROR };
  }
  return { ok: true, mileage: Number(text) };
}

export type VehicleInput = { name: string; mileage: string };
export type ParsedVehicle = { name: string; mileage: number };
export type VehicleResult =
  | { ok: true; vehicle: ParsedVehicle }
  | { ok: false; error: string };

export function validateVehicleName(
  raw: string
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim();
  if (name.length < 1 || name.length > 50) {
    return { ok: false, error: "차량 이름을 1자 이상 50자 이하로 입력해 주세요." };
  }
  return { ok: true, name };
}

export function validateVehicleInput(input: VehicleInput): VehicleResult {
  const name = validateVehicleName(input.name);
  if (!name.ok) return name;
  const mileage = validateMileage(input.mileage);
  if (!mileage.ok) return mileage;
  return { ok: true, vehicle: { name: name.name, mileage: mileage.mileage } };
}

export type ItemInput = {
  name: string;
  kmEnabled: boolean;
  km: string;
  dateEnabled: boolean;
  dateValue: string;
  dateUnit: string;
  lastReplacedOn: string;
  lastReplacedKm: string;
};

export type ParsedItem = {
  name: string;
  cycleKm: number | null;
  cycleValue: number | null;
  cycleUnit: CycleUnit | null;
  lastReplacedOn: string | null;
  lastReplacedKm: number | null;
};

export type ItemResult =
  | { ok: true; item: ParsedItem }
  | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

// 체크를 끈 주기는 버린다. 마지막 교체일과 주행거리는 항목을 추가할 때 첫 교체 기록이 되고,
// 비워 두면 기록 없이 시작한다(기본 항목처럼). 수정 때는 쓰지 않는다.
export function validateItemInput(input: ItemInput, today: string): ItemResult {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 100) {
    return fail("이름을 1자 이상 100자 이하로 입력해 주세요.");
  }

  let cycleKm: number | null = null;
  if (input.kmEnabled) {
    const text = input.km.trim();
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_CYCLE_KM) {
      return fail(
        `주행거리 주기는 1 이상 ${MAX_CYCLE_KM.toLocaleString("ko-KR")} 이하의 정수로 입력해 주세요.`
      );
    }
    cycleKm = Number(text);
  }

  let cycleValue: number | null = null;
  let cycleUnit: CycleUnit | null = null;
  if (input.dateEnabled) {
    const text = input.dateValue.trim();
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 999) {
      return fail("교체 주기는 1 이상 999 이하의 정수로 입력해 주세요.");
    }
    if (!UNITS.includes(input.dateUnit as CycleUnit)) {
      return fail("교체 주기 단위를 골라 주세요.");
    }
    cycleValue = Number(text);
    cycleUnit = input.dateUnit as CycleUnit;
  }

  let lastReplacedOn: string | null = null;
  if (input.lastReplacedOn !== "") {
    if (!isRealDate(input.lastReplacedOn)) {
      return fail("마지막 교체일 형식이 올바르지 않습니다.");
    }
    if (input.lastReplacedOn > today) {
      return fail("마지막 교체일은 오늘 이전 날짜여야 합니다.");
    }
    lastReplacedOn = input.lastReplacedOn;
  }

  let lastReplacedKm: number | null = null;
  if (input.lastReplacedKm.trim() !== "") {
    // 첫 교체 기록은 날짜가 필수라 주행거리만으로는 만들 수 없다.
    if (lastReplacedOn === null) return fail("마지막 교체일도 함께 입력해 주세요.");
    const km = validateMileage(input.lastReplacedKm);
    if (!km.ok) return fail("마지막 교체 주행거리는 0 이상의 정수로 입력해 주세요.");
    lastReplacedKm = km.mileage;
  }

  return {
    ok: true,
    item: { name, cycleKm, cycleValue, cycleUnit, lastReplacedOn, lastReplacedKm },
  };
}

type VehicleItemRow = {
  id: string;
  vehicle_id: string;
  name: string;
  status: SupplyStatus;
  last_changed_by_name: string;
  last_changed_at: string;
  cycle_km: number | null;
  cycle_value: number | null;
  cycle_unit: CycleUnit | null;
  last_replaced_on: string | null;
  last_replaced_km: number | null;
};

type VehicleRow = {
  id: string;
  name: string;
  mileage: number;
  mileage_updated_by_name: string;
  mileage_updated_at: string;
};

export function toVehicleItem(
  row: VehicleItemRow,
  records: ReplacementRecord[] = []
): VehicleItem {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    name: row.name,
    status: row.status,
    lastChangedByName: row.last_changed_by_name,
    lastChangedAt: row.last_changed_at,
    cycleKm: row.cycle_km,
    cycleValue: row.cycle_value,
    cycleUnit: row.cycle_unit,
    lastReplacedOn: row.last_replaced_on,
    lastReplacedKm: row.last_replaced_km,
    records,
  };
}

export function toVehicle(
  row: VehicleRow,
  items: VehicleItemRow[],
  records: Map<string, ReplacementRecord[]> = new Map()
): Vehicle {
  return {
    id: row.id,
    name: row.name,
    mileage: row.mileage,
    mileageUpdatedByName: row.mileage_updated_by_name,
    mileageUpdatedAt: row.mileage_updated_at,
    items: items
      .filter((item) => item.vehicle_id === row.id)
      .map((item) => toVehicleItem(item, records.get(item.id))),
  };
}

// 교체 임박 또는 교체 시기 지남 표시가 붙은 항목 수. 상태와 상관없이 세고,
// 차량마다 자기 현재 주행거리로 판단한다.
export function countDueVehicleItems(vehicles: Vehicle[], today: string): number {
  return vehicles.reduce(
    (total, vehicle) =>
      total +
      vehicle.items.filter(
        (item) => vehicleItemDue(item, vehicle.mileage, today).overall !== null
      ).length,
    0
  );
}
