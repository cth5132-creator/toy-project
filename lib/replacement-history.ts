import { isRealDate } from "@/lib/replacement";
import { validateMileage } from "@/lib/vehicles";

export type ReplacementRecord = {
  id: string;
  replacedOn: string;
  replacedKm: number | null;
  recordedByName: string;
  createdAt: string;
};

export type ReplacementRecordRow = {
  id: string;
  replaced_on: string;
  replaced_km: number | null;
  recorded_by_name: string;
  created_at: string;
};

export function toRecord(row: ReplacementRecordRow): ReplacementRecord {
  return {
    id: row.id,
    replacedOn: row.replaced_on,
    replacedKm: row.replaced_km,
    recordedByName: row.recorded_by_name,
    createdAt: row.created_at,
  };
}

// 날짜가 늦은 기록이 위, 날짜가 같으면 나중에 남긴 기록이 위.
export function sortRecords(records: ReplacementRecord[]): ReplacementRecord[] {
  return [...records].sort(
    (a, b) =>
      b.replacedOn.localeCompare(a.replacedOn) ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

export type RecordInput = { date: string; km: string };

export type RecordResult =
  | { ok: true; record: { replacedOn: string; replacedKm: number | null } }
  | { ok: false; error: string };

export function validateRecordInput(
  input: RecordInput,
  today: string,
  withKm: boolean
): RecordResult {
  if (input.date === "") return { ok: false, error: "교체한 날짜를 입력해 주세요." };
  if (!isRealDate(input.date)) {
    return { ok: false, error: "교체한 날짜 형식이 올바르지 않습니다." };
  }
  if (input.date > today) {
    return { ok: false, error: "교체한 날짜는 오늘 이전 날짜여야 합니다." };
  }

  let replacedKm: number | null = null;
  if (withKm && input.km.trim() !== "") {
    const km = validateMileage(input.km);
    if (!km.ok) return { ok: false, error: km.error };
    replacedKm = km.mileage;
  }

  return { ok: true, record: { replacedOn: input.date, replacedKm } };
}

export type ReplacementRecordRowWithOwner = ReplacementRecordRow & {
  supply_id: string | null;
  vehicle_item_id: string | null;
};

// 항목 id별 교체 기록. 기록은 집 소모품이나 차량 항목 중 한쪽에만 속한다.
export function groupRecords(
  rows: ReplacementRecordRowWithOwner[]
): Map<string, ReplacementRecord[]> {
  const grouped = new Map<string, ReplacementRecord[]>();
  for (const row of rows) {
    const owner = row.supply_id ?? row.vehicle_item_id;
    if (owner === null) continue;
    grouped.set(owner, [...(grouped.get(owner) ?? []), toRecord(row)]);
  }
  return grouped;
}

export const RECORD_COLUMNS =
  "id, supply_id, vehicle_item_id, replaced_on, replaced_km, recorded_by_name, created_at";
