export type CycleUnit = "day" | "week" | "month";
export type DueState = "soon" | "overdue";

export const UNIT_LABEL: Record<CycleUnit, string> = {
  day: "일",
  week: "주",
  month: "개월",
};

export const UNITS = Object.keys(UNIT_LABEL) as CycleUnit[];
const SOON_DAYS = 7;

// "YYYY-MM-DD" 날짜 문자열만 다룬다. 시간대가 끼어들지 않게 UTC 자정으로 계산한다.
function parse(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function format(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isRealDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && format(parse(date)) === date;
}

export function addCycle(date: string, value: number, unit: CycleUnit): string {
  const start = parse(date);

  if (unit === "month") {
    const totalMonths = start.getUTCFullYear() * 12 + start.getUTCMonth() + value;
    const year = Math.floor(totalMonths / 12);
    const month = totalMonths % 12;
    // 해당 월에 같은 날짜가 없으면 그 달의 마지막 날로 맞춘다.
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return format(new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay))));
  }

  const days = unit === "week" ? value * 7 : value;
  return format(new Date(start.getTime() + days * 86_400_000));
}

export function nextDueDate(
  value: number | null,
  unit: CycleUnit | null,
  lastReplacedOn: string | null
): string | null {
  if (value === null || unit === null || lastReplacedOn === null) return null;
  return addCycle(lastReplacedOn, value, unit);
}

export function dueState(due: string | null, today: string): DueState | null {
  if (due === null) return null;
  const daysLeft = Math.round((parse(due).getTime() - parse(today).getTime()) / 86_400_000);
  if (daysLeft < 0) return "overdue";
  return daysLeft <= SOON_DAYS ? "soon" : null;
}

export function todayInSeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);
}

export type CycleInput = { value: string; unit: string; date: string };

export type CycleResult =
  | { ok: true; cycle: { value: number; unit: CycleUnit; lastReplacedOn: string | null } | null }
  | { ok: false; error: string };

export function validateCycleInput(input: CycleInput, today: string): CycleResult {
  const rawValue = input.value.trim();
  if (rawValue === "") return { ok: true, cycle: null };

  const value = Number(rawValue);
  if (!/^\d+$/.test(rawValue) || value < 1 || value > 999) {
    return { ok: false, error: "교체 주기는 1 이상 999 이하의 정수로 입력해 주세요." };
  }
  if (!UNITS.includes(input.unit as CycleUnit)) {
    return { ok: false, error: "교체 주기 단위를 골라 주세요." };
  }
  // 마지막 교체일은 비워 둘 수 있다. 입력하면 첫 교체 기록이 된다.
  if (input.date !== "") {
    if (!isRealDate(input.date)) {
      return { ok: false, error: "마지막 교체일 형식이 올바르지 않습니다." };
    }
    if (input.date > today) {
      return { ok: false, error: "마지막 교체일은 오늘 이전 날짜여야 합니다." };
    }
  }

  return {
    ok: true,
    cycle: {
      value,
      unit: input.unit as CycleUnit,
      lastReplacedOn: input.date === "" ? null : input.date,
    },
  };
}
