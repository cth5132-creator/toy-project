import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { SharePanel } from "@/components/share-panel";
import type { ListMember, ReceivedRequest, SentRequest } from "@/lib/sharing";

const actions = vi.hoisted(() => ({
  sendShareRequest: vi.fn(),
  cancelShareRequest: vi.fn(),
  acceptShareRequest: vi.fn(),
  declineShareRequest: vi.fn(),
  leaveShare: vi.fn(),
  removeMember: vi.fn(),
  transferOwner: vi.fn(),
}));

vi.mock("@/app/share-actions", () => actions);

const me: ListMember = { userId: "u-me", displayName: "민수", role: "owner", isMe: true };
const chaeun: ListMember = { userId: "u-chaeun", displayName: "채은", role: "guest", isMe: false };
const guestMe: ListMember = { userId: "u-guest", displayName: "채은", role: "guest", isMe: true };
const owner: ListMember = { userId: "u-owner", displayName: "민수", role: "owner", isMe: false };

const request: ReceivedRequest = {
  id: "r1",
  requestedByName: "지수",
  requestedByEmail: "jisu@t.test",
};

function renderPanel(
  props: Partial<{
    members: ListMember[];
    sent: SentRequest[];
    received: ReceivedRequest[];
    counts: { supplies: number; vehicles: number } | null;
  }> = {}
) {
  return render(
    <SharePanel
      members={[me]}
      sent={[]}
      received={[]}
      counts={{ supplies: 3, vehicles: 1 }}
      {...props}
    />
  );
}

beforeEach(() => {
  Object.values(actions).forEach((fn) => fn.mockReset().mockResolvedValue({}));
});

test("혼자 쓰는 사람은 혼자 쓰고 있다는 안내와 요청 입력란을 본다 (인수 기준 3, 16)", () => {
  renderPanel();

  expect(screen.getByText("아직 혼자 쓰고 있습니다.")).toBeInTheDocument();
  expect(screen.getByLabelText("공유할 사람의 이메일")).toBeInTheDocument();
  expect(screen.queryByText(/공유 중/)).not.toBeInTheDocument();
});

test("공유 중이면 같이 쓰는 사람의 이름과 오너 표시를 보여 준다 (인수 기준 16)", () => {
  renderPanel({ members: [me, chaeun] });

  const items = screen.getAllByRole("listitem");
  expect(items[0]).toHaveTextContent("민수");
  expect(items[0]).toHaveTextContent("나");
  expect(items[0]).toHaveTextContent("오너");
  expect(items[1]).toHaveTextContent("채은");
  expect(items[1]).toHaveTextContent("게스트");
});

test("게스트는 요청 입력란 없이 오너만 보낼 수 있다는 안내를 본다 (인수 기준 13)", () => {
  renderPanel({ members: [owner, guestMe] });

  expect(screen.queryByLabelText("공유할 사람의 이메일")).not.toBeInTheDocument();
  expect(screen.getByText(/오너만/)).toBeInTheDocument();
});

test("이메일을 입력해 요청을 보내면 같은 안내가 뜬다 (인수 기준 3, 5)", async () => {
  renderPanel();

  fireEvent.change(screen.getByLabelText("공유할 사람의 이메일"), {
    target: { value: "chaeun@t.test" },
  });
  fireEvent.click(screen.getByRole("button", { name: "공유 요청 보내기" }));

  await waitFor(() =>
    expect(actions.sendShareRequest).toHaveBeenCalledWith("chaeun@t.test")
  );
  expect(
    await screen.findByText("요청을 보냈습니다. 상대가 앱을 열어 수락하면 공유가 시작됩니다.")
  ).toBeInTheDocument();
  expect(screen.getByLabelText("공유할 사람의 이메일")).toHaveValue("");
});

test("요청이 거절되면 이유를 보이고 입력을 지우지 않는다 (인수 기준 6)", async () => {
  actions.sendShareRequest.mockResolvedValue({ error: "내 이메일에는 요청할 수 없습니다." });
  renderPanel();

  fireEvent.change(screen.getByLabelText("공유할 사람의 이메일"), {
    target: { value: "me@t.test" },
  });
  fireEvent.click(screen.getByRole("button", { name: "공유 요청 보내기" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("내 이메일에는 요청할 수 없습니다.");
  expect(screen.getByLabelText("공유할 사람의 이메일")).toHaveValue("me@t.test");
  expect(screen.queryByText(/요청을 보냈습니다/)).not.toBeInTheDocument();
});

test("이메일이 비어 있으면 요청을 보낼 수 없다", () => {
  renderPanel();

  expect(screen.getByRole("button", { name: "공유 요청 보내기" })).toBeDisabled();
});

test("보낸 요청은 대기 중으로 보이고 취소할 수 있다 (인수 기준 4)", async () => {
  renderPanel({ sent: [{ id: "s1", email: "chaeun@t.test" }] });

  const item = screen.getByText("chaeun@t.test").closest("li") as HTMLElement;
  expect(item).toHaveTextContent("대기 중");
  fireEvent.click(within(item).getByRole("button", { name: "chaeun@t.test 요청 취소" }));

  await waitFor(() => expect(actions.cancelShareRequest).toHaveBeenCalledWith("s1"));
});

test("받은 요청에는 요청자의 이름과 이메일이 보인다 (인수 기준 7)", () => {
  renderPanel({ received: [request] });

  const item = screen.getByText(/지수/).closest("li") as HTMLElement;
  expect(item).toHaveTextContent("jisu@t.test");
  expect(within(item).getByRole("button", { name: /수락/ })).toBeEnabled();
  expect(within(item).getByRole("button", { name: /거절/ })).toBeEnabled();
});

test("수락을 누르면 내 목록이 사라진다는 경고와 항목 수가 먼저 뜬다 (인수 기준 8)", () => {
  renderPanel({ received: [request], counts: { supplies: 3, vehicles: 1 } });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));

  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent("지수");
  expect(dialog).toHaveTextContent("합쳐지고");
  expect(dialog).toHaveTextContent("지금 내 목록은 사라집니다");
  expect(dialog).toHaveTextContent("되돌릴 수 없습니다");
  expect(dialog).toHaveTextContent("집 소모품 3개");
  expect(dialog).toHaveTextContent("차량 1대");
  expect(actions.acceptShareRequest).not.toHaveBeenCalled();
});

test("경고 확인창을 취소하면 아무것도 바뀌지 않는다 (인수 기준 8)", async () => {
  renderPanel({ received: [request] });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "취소" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(actions.acceptShareRequest).not.toHaveBeenCalled();
});

test("확인하면 수락하고 확인창이 닫힌다 (인수 기준 9)", async () => {
  renderPanel({ received: [request] });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", { name: "합치고 수락" })
  );

  await waitFor(() => expect(actions.acceptShareRequest).toHaveBeenCalledWith("r1"));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});

test("수락이 거절되면 확인창에 이유가 보인다 (인수 기준 11)", async () => {
  actions.acceptShareRequest.mockResolvedValue({
    error: "이미 다른 사람과 공유 중이라 수락할 수 없습니다.",
  });
  renderPanel({ received: [request] });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", { name: "합치고 수락" })
  );

  expect(await screen.findByRole("alert")).toHaveTextContent("이미 다른 사람과 공유 중이라");
});

test("거절하면 요청만 거절한다 (인수 기준 10)", async () => {
  renderPanel({ received: [request] });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 거절" }));

  await waitFor(() => expect(actions.declineShareRequest).toHaveBeenCalledWith("r1"));
  expect(actions.acceptShareRequest).not.toHaveBeenCalled();
});

test("이미 공유 중이면 수락은 막히고 이유가 보이며 거절은 할 수 있다 (인수 기준 11)", () => {
  renderPanel({ members: [me, chaeun], received: [request] });

  expect(screen.getByRole("button", { name: "지수 요청 수락" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "지수 요청 거절" })).toBeEnabled();
  expect(screen.getByText("이미 다른 사람과 공유 중이라 수락할 수 없습니다.")).toBeInTheDocument();
});

test("항목 수를 읽지 못해도 경고는 뜬다", () => {
  renderPanel({ received: [request], counts: null });

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));

  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent("지금 내 목록은 사라집니다");
  expect(dialog).not.toHaveTextContent("집 소모품");
});

test("표시 이름이 같은 구성원이 여럿이어도 경고 없이 모두 보인다", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const nameless = (id: string): ListMember => ({
    userId: id,
    displayName: "이름 없음",
    role: "guest",
    isMe: false,
  });
  renderPanel({ members: [me, nameless("u1"), nameless("u2")] });

  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(error).not.toHaveBeenCalled();
  error.mockRestore();
});

test("오너는 게스트마다 내보내기 단추를 보고 자기와 오너에게는 없다 (sharing-leave 인수 기준 5, 8)", () => {
  renderPanel({ members: [me, chaeun] });

  expect(screen.getByRole("button", { name: "채은 내보내기" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "민수 내보내기" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "공유에서 나가기" })).not.toBeInTheDocument();
});

test("내보내기를 누르면 복사본을 가져가고 되돌릴 수 없다는 확인창이 먼저 뜬다 (sharing-leave 인수 기준 5, 11)", () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 내보내기" }));

  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent("채은");
  expect(dialog).toHaveTextContent("복사본");
  expect(dialog).toHaveTextContent("서로 보이지 않습니다");
  expect(dialog).toHaveTextContent("되돌릴 수 없습니다");
  expect(actions.removeMember).not.toHaveBeenCalled();
});

test("내보내기를 확인하면 고른 사람을 내보낸다 (sharing-leave 인수 기준 5)", async () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 내보내기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "내보내기" }));

  await waitFor(() => expect(actions.removeMember).toHaveBeenCalledWith("u-chaeun"));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});

test("내보내기 확인창을 취소하면 아무것도 바뀌지 않는다", async () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 내보내기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "취소" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(actions.removeMember).not.toHaveBeenCalled();
});

test("내보내기가 거절되면 확인창에 이유가 보인다", async () => {
  actions.removeMember.mockResolvedValue({ error: "이미 공유에서 나간 사람입니다." });
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 내보내기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "내보내기" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("이미 공유에서 나간 사람입니다.");
});

test("게스트는 공유에서 나가기 단추를 보고 다른 사람을 내보낼 수는 없다 (sharing-leave 인수 기준 1, 5)", () => {
  renderPanel({ members: [owner, guestMe] });

  expect(screen.getByRole("button", { name: "공유에서 나가기" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /내보내기/ })).not.toBeInTheDocument();
});

test("나가기를 누르면 복사본이 내 목록이 되고 이후 변경은 서로 보이지 않는다는 확인창이 먼저 뜬다 (sharing-leave 인수 기준 1)", () => {
  renderPanel({ members: [owner, guestMe] });

  fireEvent.click(screen.getByRole("button", { name: "공유에서 나가기" }));

  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent("복사본이 내 목록이 되고");
  expect(dialog).toHaveTextContent("서로 보이지 않습니다");
  expect(dialog).toHaveTextContent("되돌릴 수 없습니다");
  expect(actions.leaveShare).not.toHaveBeenCalled();
});

test("나가기를 확인하면 나간다 (sharing-leave 인수 기준 1)", async () => {
  renderPanel({ members: [owner, guestMe] });

  fireEvent.click(screen.getByRole("button", { name: "공유에서 나가기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "나가기" }));

  await waitFor(() => expect(actions.leaveShare).toHaveBeenCalledTimes(1));
});

test("나가기 확인창을 취소하면 나가지 않는다 (sharing-leave 인수 기준 1)", async () => {
  renderPanel({ members: [owner, guestMe] });

  fireEvent.click(screen.getByRole("button", { name: "공유에서 나가기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "취소" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(actions.leaveShare).not.toHaveBeenCalled();
});

test("혼자 쓰는 오너에게는 나가기도 내보내기도 없다 (sharing-leave 인수 기준 7, 8)", () => {
  renderPanel({ members: [me] });

  expect(screen.queryByRole("button", { name: /내보내기|나가기/ })).not.toBeInTheDocument();
});

test("오너는 게스트마다 오너 넘기기 단추를 보고 자기와 오너에게는 없다 (sharing-owner-transfer 인수 기준 1)", () => {
  renderPanel({ members: [me, chaeun] });

  expect(screen.getByRole("button", { name: "채은 오너 넘기기" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "민수 오너 넘기기" })).not.toBeInTheDocument();
});

test("게스트와 혼자 쓰는 오너에게는 오너 넘기기가 없다 (sharing-owner-transfer 인수 기준 1)", () => {
  const { unmount } = renderPanel({ members: [owner, guestMe] });
  expect(screen.queryByRole("button", { name: /오너 넘기기/ })).not.toBeInTheDocument();
  unmount();

  renderPanel({ members: [me] });
  expect(screen.queryByRole("button", { name: /오너 넘기기/ })).not.toBeInTheDocument();
});

test("오너 넘기기를 누르면 받을 사람과 결과를 알리는 확인창이 먼저 뜬다 (sharing-owner-transfer 인수 기준 2)", () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 오너 넘기기" }));

  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent("채은");
  expect(dialog).toHaveTextContent("게스트가 되어 계속 같이 씁니다");
  expect(dialog).toHaveTextContent("초대하고 내보낼 수 있습니다");
  expect(dialog).toHaveTextContent("대기 중인 공유 요청은 사라집니다");
  expect(actions.transferOwner).not.toHaveBeenCalled();
});

test("넘기기를 확인하면 고른 사람에게 넘긴다 (sharing-owner-transfer 인수 기준 3)", async () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 오너 넘기기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "넘기기" }));

  await waitFor(() => expect(actions.transferOwner).toHaveBeenCalledWith("u-chaeun"));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});

test("넘기기 확인창을 취소하면 아무것도 바뀌지 않는다 (sharing-owner-transfer 인수 기준 2)", async () => {
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 오너 넘기기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "취소" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(actions.transferOwner).not.toHaveBeenCalled();
});

test("넘기기가 거절되면 확인창에 이유가 보인다 (sharing-owner-transfer 인수 기준 9)", async () => {
  actions.transferOwner.mockResolvedValue({ error: "이미 공유에서 나간 사람입니다." });
  renderPanel({ members: [me, chaeun] });

  fireEvent.click(screen.getByRole("button", { name: "채은 오너 넘기기" }));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "넘기기" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("이미 공유에서 나간 사람입니다.");
});
