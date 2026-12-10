import { describe, expect, test } from "vitest";

import {
  sortRecords,
  toRecord,
  validateRecordInput,
  type ReplacementRecord,
} from "@/lib/replacement-history";

const TODAY = "2026-12-10";

const record = (
  id: string,
  replacedOn: string,
  createdAt: string,
  replacedKm: number | null = null
): ReplacementRecord => ({
  id,
  replacedOn,
  replacedKm,
  recordedByName: "민수",
  createdAt,
});

describe("sortRecords: 최근 기록이 위 (인수 기준 1)", () => {
  test("날짜가 늦은 기록이 위에 온다", () => {
    const sorted = sortRecords([
      record("a", "2026-03-01", "2026-12-01T00:00:00Z"),
      record("b", "2026-09-15", "2026-12-02T00:00:00Z"),
      record("c", "2026-06-10", "2026-12-03T00:00:00Z"),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["b", "c", "a"]);
  });

  test("날짜가 같으면 나중에 남긴 기록이 위에 온다", () => {
    const sorted = sortRecords([
      record("first", "2026-12-10", "2026-12-10T01:00:00Z"),
      record("second", "2026-12-10", "2026-12-10T05:00:00Z"),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["second", "first"]);
  });

  test("원본 배열을 바꾸지 않는다", () => {
    const input = [
      record("a", "2026-03-01", "2026-12-01T00:00:00Z"),
      record("b", "2026-09-15", "2026-12-02T00:00:00Z"),
    ];
    sortRecords(input);
    expect(input.map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("validateRecordInput: 기록 추가 입력 (인수 기준 5)", () => {
  test("날짜만 있어도 통과하고 주행거리는 없는 것으로 본다", () => {
    expect(validateRecordInput({ date: "2026-09-10", km: "" }, TODAY, true)).toEqual({
      ok: true,
      record: { replacedOn: "2026-09-10", replacedKm: null },
    });
  });

  test("차량 항목은 주행거리를 정수로 받는다", () => {
    expect(validateRecordInput({ date: "2026-09-10", km: "26000" }, TODAY, true)).toEqual({
      ok: true,
      record: { replacedOn: "2026-09-10", replacedKm: 26_000 },
    });
  });

  test("오늘 날짜는 받는다", () => {
    expect(validateRecordInput({ date: TODAY, km: "" }, TODAY, false).ok).toBe(true);
  });

  test("집 소모품은 주행거리를 받지 않고 버린다", () => {
    expect(validateRecordInput({ date: "2026-09-10", km: "26000" }, TODAY, false)).toEqual({
      ok: true,
      record: { replacedOn: "2026-09-10", replacedKm: null },
    });
  });

  test.each([
    ["날짜 비어 있음", { date: "", km: "" }],
    ["미래 날짜", { date: "2026-12-11", km: "" }],
    ["존재하지 않는 날짜", { date: "2026-02-30", km: "" }],
    ["음수 주행거리", { date: "2026-09-10", km: "-1" }],
    ["소수 주행거리", { date: "2026-09-10", km: "1.5" }],
    ["너무 큰 주행거리", { date: "2026-09-10", km: "10000000" }],
  ])("%s는 저장하지 않고 이유를 알려 준다", (_label, input) => {
    const result = validateRecordInput(input, TODAY, true);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
  });
});

describe("toRecord", () => {
  test("DB 행을 화면용 기록으로 바꾼다", () => {
    expect(
      toRecord({
        id: "r1",
        replaced_on: "2026-09-10",
        replaced_km: 26_000,
        recorded_by_name: "채은",
        created_at: "2026-09-10T03:00:00Z",
      })
    ).toEqual({
      id: "r1",
      replacedOn: "2026-09-10",
      replacedKm: 26_000,
      recordedByName: "채은",
      createdAt: "2026-09-10T03:00:00Z",
    });
  });
});
