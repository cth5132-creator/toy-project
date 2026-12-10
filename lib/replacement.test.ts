import { describe, expect, test } from "vitest";

import {
  addCycle,
  dueState,
  nextDueDate,
  todayInSeoul,
  validateCycleInput,
} from "@/lib/replacement";

describe("addCycle (인수 기준 3, 4)", () => {
  test("개월은 같은 날짜의 N개월 뒤다", () => {
    expect(addCycle("2026-12-10", 3, "month")).toBe("2027-03-10");
  });

  test("해당 월에 같은 날짜가 없으면 그 달의 마지막 날이다", () => {
    expect(addCycle("2026-11-30", 3, "month")).toBe("2027-02-28");
    expect(addCycle("2027-12-31", 2, "month")).toBe("2028-02-29");
  });

  test("주는 7일, 일은 그대로 더한다", () => {
    expect(addCycle("2026-12-10", 2, "week")).toBe("2026-12-24");
    expect(addCycle("2026-12-25", 10, "day")).toBe("2027-01-04");
  });
});

describe("nextDueDate", () => {
  test("주기나 마지막 교체일이 없으면 null이다", () => {
    expect(nextDueDate(null, null, null)).toBeNull();
    expect(nextDueDate(3, "month", null)).toBeNull();
    expect(nextDueDate(null, null, "2026-12-10")).toBeNull();
  });
});

describe("dueState (인수 기준 5)", () => {
  test("8일 이상 남았으면 표시가 없다", () => {
    expect(dueState("2026-12-18", "2026-12-10")).toBeNull();
  });

  test("7일 이하로 남았거나 당일이면 임박이다", () => {
    expect(dueState("2026-12-17", "2026-12-10")).toBe("soon");
    expect(dueState("2026-12-10", "2026-12-10")).toBe("soon");
  });

  test("이미 지났으면 지남이다", () => {
    expect(dueState("2026-12-09", "2026-12-10")).toBe("overdue");
  });

  test("다음 교체 시기가 없으면 null이다", () => {
    expect(dueState(null, "2026-12-10")).toBeNull();
  });
});

describe("todayInSeoul", () => {
  test("UTC 자정 직전도 한국 시간 날짜로 계산한다", () => {
    expect(todayInSeoul(new Date("2026-12-09T16:00:00Z"))).toBe("2026-12-10");
    expect(todayInSeoul(new Date("2026-12-09T14:59:00Z"))).toBe("2026-12-09");
  });
});

describe("validateCycleInput (인수 기준 1, 2, 12)", () => {
  const today = "2026-12-10";

  test("주기를 비우면 주기 없음으로 통과한다", () => {
    expect(validateCycleInput({ value: "", unit: "month", date: "" }, today)).toEqual({
      ok: true,
      cycle: null,
    });
  });

  test("주기와 날짜가 있으면 정규화해 돌려준다", () => {
    expect(
      validateCycleInput({ value: "3", unit: "month", date: "2026-12-01" }, today)
    ).toEqual({
      ok: true,
      cycle: { value: 3, unit: "month", lastReplacedOn: "2026-12-01" },
    });
  });

  test("1 이상 999 이하의 정수가 아니면 거절한다", () => {
    for (const value of ["0", "1000", "-1", "1.5", "abc"]) {
      const result = validateCycleInput({ value, unit: "day", date: "2026-12-01" }, today);
      expect(result.ok).toBe(false);
    }
  });

  // replacement-history 인수 기준 11, 12: 마지막 교체일은 비워도 저장된다(교체 기록 없음).
  test("주기가 있고 마지막 교체일이 비어 있으면 기록 없는 주기로 통과한다", () => {
    expect(validateCycleInput({ value: "3", unit: "month", date: "" }, today)).toEqual({
      ok: true,
      cycle: { value: 3, unit: "month", lastReplacedOn: null },
    });
  });

  test("오늘보다 미래 날짜는 거절한다", () => {
    const result = validateCycleInput(
      { value: "3", unit: "month", date: "2026-12-11" },
      today
    );
    expect(result.ok).toBe(false);
  });

  test("알 수 없는 단위나 잘못된 날짜 형식은 거절한다", () => {
    expect(validateCycleInput({ value: "3", unit: "year", date: "2026-12-01" }, today).ok).toBe(false);
    expect(validateCycleInput({ value: "3", unit: "day", date: "2026-02-30" }, today).ok).toBe(false);
  });
});
