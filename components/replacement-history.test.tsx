import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { ReplacementHistory } from "@/components/replacement-history";
import type { ReplacementRecord } from "@/lib/replacement-history";

const actions = vi.hoisted(() => ({
  addReplacementRecord: vi.fn(async () => ({})),
  deleteReplacementRecord: vi.fn(async () => ({})),
}));

vi.mock("@/app/record-actions", () => actions);

const TODAY = "2026-12-10";

const records: ReplacementRecord[] = [
  { id: "old", replacedOn: "2026-03-01", replacedKm: 13_000, recordedByName: "기존 기록", createdAt: "2026-12-01T00:00:00Z" },
  { id: "new", replacedOn: "2026-09-15", replacedKm: 26_000, recordedByName: "채은", createdAt: "2026-09-15T03:00:00Z" },
];

const run = (action: () => Promise<{ error?: string }>, onDone?: () => void) => {
  void action().then((result) => {
    if (!result.error) onDone?.();
  });
};

function setup(overrides: Partial<React.ComponentProps<typeof ReplacementHistory>> = {}) {
  return render(
    <ReplacementHistory
      owner={{ kind: "vehicle", id: "i1" }}
      records={records}
      withKm
      today={TODAY}
      disabled={false}
      run={run}
      {...overrides}
    />
  );
}

beforeEach(() => {
  actions.addReplacementRecord.mockClear();
  actions.deleteReplacementRecord.mockClear();
});

test("기본은 접혀 있고 건수가 보인다 (인수 기준 1)", () => {
  setup();
  const toggle = screen.getByRole("button", { name: "교체 이력 (2건)" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("채은")).not.toBeInTheDocument();
});

test("펼치면 기록이 최근 순으로 날짜, 주행거리, 기록한 사람과 함께 보인다 (인수 기준 1, 2)", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (2건)" }));

  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent("9월 15일");
  expect(rows[0]).toHaveTextContent("26,000km");
  expect(rows[0]).toHaveTextContent("채은");
  expect(rows[1]).toHaveTextContent("3월 1일");
  expect(rows[1]).toHaveTextContent("기존 기록");
});

test("집 소모품 기록은 주행거리를 보이지 않는다 (인수 기준 2)", () => {
  setup({
    owner: { kind: "supply", id: "s1" },
    withKm: false,
    records: [{ ...records[1], replacedKm: null }],
  });
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (1건)" }));
  expect(screen.getByRole("listitem")).not.toHaveTextContent("km");
});

test("기록이 없으면 빈 안내를 보여준다 (인수 기준 1)", () => {
  setup({ records: [] });
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (0건)" }));
  expect(screen.getByText("아직 교체 기록이 없습니다")).toBeInTheDocument();
});

test("기록 추가는 날짜 기본값이 오늘이고 차량 항목은 주행거리도 받는다 (인수 기준 5)", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (2건)" }));

  const date = screen.getByLabelText("교체한 날짜");
  expect(date).toHaveValue(TODAY);
  expect(date).toHaveAttribute("max", TODAY);

  fireEvent.change(date, { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("교체 주행거리 (km)"), { target: { value: "40000" } });
  fireEvent.click(screen.getByRole("button", { name: "기록 추가" }));

  expect(actions.addReplacementRecord).toHaveBeenCalledWith(
    { kind: "vehicle", id: "i1" },
    { date: "2026-11-01", km: "40000" }
  );
});

test("집 소모품은 주행거리 입력란이 없다 (인수 기준 5)", () => {
  setup({ owner: { kind: "supply", id: "s1" }, withKm: false });
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (2건)" }));
  expect(screen.queryByLabelText("교체 주행거리 (km)")).not.toBeInTheDocument();
  expect(screen.getByLabelText("교체한 날짜")).toBeInTheDocument();
});

test("기록 삭제는 확인창을 거치고 취소하면 아무것도 바뀌지 않는다 (인수 기준 8)", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (2건)" }));

  const row = screen.getAllByRole("listitem")[0];
  fireEvent.click(within(row).getByRole("button", { name: /삭제/ }));
  expect(await screen.findByText(/기록을 삭제할까요/)).toBeInTheDocument();
  expect(actions.deleteReplacementRecord).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(actions.deleteReplacementRecord).not.toHaveBeenCalled();
});

test("확인하면 그 기록만 지운다 (인수 기준 8)", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "교체 이력 (2건)" }));

  const row = screen.getAllByRole("listitem")[0];
  fireEvent.click(within(row).getByRole("button", { name: /삭제/ }));
  await screen.findByText(/기록을 삭제할까요/);
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));

  expect(actions.deleteReplacementRecord).toHaveBeenCalledWith("new");
});
