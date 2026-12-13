import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppHeader } from "@/components/app-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const dismiss = vi.hoisted(() => vi.fn());
const dismissOwner = vi.hoisted(() => vi.fn());
vi.mock("@/app/share-actions", () => ({
  dismissRemovedNotice: dismiss,
  dismissOwnerNotice: dismissOwner,
}));

const dueCounts = { home: 0, vehicles: 0 };

test("공유 화면으로 가는 링크가 있다", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 0, removedBy: null, ownerFrom: null }}
    />
  );

  expect(screen.getByRole("link", { name: "공유" })).toHaveAttribute("href", "/share");
  expect(screen.queryByText(/공유 중/)).not.toBeInTheDocument();
});

test("같이 쓰는 중이면 사람 수를 보여 준다 (인수 기준 16)", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 3, incoming: 0, removedBy: null, ownerFrom: null }}
    />
  );

  expect(screen.getByText(/3명이 공유 중/)).toBeInTheDocument();
});

test("받은 요청이 있으면 링크에 건수가 붙는다 (인수 기준 7)", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 2, removedBy: null, ownerFrom: null }}
    />
  );

  expect(screen.getByRole("link", { name: /공유.*받은 요청 2건/ })).toBeInTheDocument();
});

test("공유 정보를 읽지 못해도 링크는 남고 표시는 없다", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: null, incoming: null, removedBy: null, ownerFrom: null }}
    />
  );

  expect(screen.getByRole("link", { name: "공유" })).toBeInTheDocument();
  expect(screen.queryByText(/공유 중/)).not.toBeInTheDocument();
});

test("내보내졌다면 안내가 한 번 보이고 닫으면 지운다 (sharing-leave 인수 기준 6)", async () => {
  dismiss.mockResolvedValue({});
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 0, removedBy: "채은", ownerFrom: null }}
    />
  );

  const notice = screen.getByRole("status");
  expect(notice).toHaveTextContent("채은님이 공유에서 내보냈습니다");
  expect(notice).toHaveTextContent("복사본이 내 목록입니다");

  fireEvent.click(screen.getByRole("button", { name: "확인" }));
  await waitFor(() => expect(dismiss).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
});

test("내보내진 적이 없으면 안내가 없다", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 0, removedBy: null, ownerFrom: null }}
    />
  );

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("오너를 넘겨받았다면 누가 넘겼는지 안내가 한 번 보이고 닫으면 지운다 (sharing-owner-transfer 인수 기준 7)", async () => {
  dismissOwner.mockResolvedValue({});
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 2, incoming: 0, removedBy: null, ownerFrom: "채은" }}
    />
  );

  const notice = screen.getByRole("status");
  expect(notice).toHaveTextContent("채은님이 오너를 넘겼습니다");
  expect(notice).toHaveTextContent("이제 내가 오너입니다");

  fireEvent.click(screen.getByRole("button", { name: "확인" }));
  await waitFor(() => expect(dismissOwner).toHaveBeenCalledTimes(1));
  expect(dismiss).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
});
