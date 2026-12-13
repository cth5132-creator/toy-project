"use client";

import { useState, useTransition } from "react";

import {
  acceptShareRequest,
  cancelShareRequest,
  declineShareRequest,
  leaveShare,
  removeMember,
  sendShareRequest,
  transferOwner,
} from "@/app/share-actions";
import type { ActionResult } from "@/app/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ListMember, ReceivedRequest, SentRequest } from "@/lib/sharing";

const SENT_MESSAGE =
  "요청을 보냈습니다. 상대가 앱을 열어 수락하면 공유가 시작됩니다.";
const CANNOT_ACCEPT = "이미 다른 사람과 공유 중이라 수락할 수 없습니다.";

type Run = (action: () => Promise<ActionResult>, onDone?: () => void) => void;

export function SharePanel({
  members,
  sent,
  received,
  counts,
}: {
  members: ListMember[];
  sent: SentRequest[];
  received: ReceivedRequest[];
  counts: { supplies: number; vehicles: number } | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run: Run = (action, onDone) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else onDone?.();
    });
  };

  const shared = members.length > 1;
  const isOwner = members.find((m) => m.isMe)?.role !== "guest";

  return (
    <div className="flex w-full flex-col gap-8">
      <section className="flex flex-col gap-3" aria-labelledby="members-heading">
        <h2 id="members-heading" className="font-heading text-lg font-semibold">
          같이 쓰는 사람
        </h2>
        {shared ? (
          <ul className="flex flex-col gap-2">
            {members.map((member, index) => (
              <li key={index}>
                <Card size="sm">
                  <CardContent className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words">
                      {member.displayName}
                      {member.isMe && (
                        <span className="text-muted-foreground"> (나)</span>
                      )}
                    </span>
                    <span className="flex flex-wrap items-center justify-end gap-x-2">
                      <Badge variant={member.role === "owner" ? "default" : "outline"}>
                        {member.role === "owner" ? "오너" : "게스트"}
                      </Badge>
                      {isOwner && !member.isMe && (
                        <>
                          <TransferButton member={member} disabled={isPending} />
                          <RemoveButton member={member} disabled={isPending} />
                        </>
                      )}
                    </span>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">아직 혼자 쓰고 있습니다.</p>
        )}
        {shared && !isOwner && (
          <div>
            <LeaveButton disabled={isPending} />
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {isOwner ? (
        <section className="flex flex-col gap-3" aria-labelledby="send-heading">
          <h2 id="send-heading" className="font-heading text-lg font-semibold">
            공유 요청 보내기
          </h2>
          <SendForm disabled={isPending} run={run} onSent={() => setNotice(SENT_MESSAGE)} />
          {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
          {sent.length > 0 && (
            <ul className="flex flex-col gap-2">
              {sent.map((request) => (
                <li key={request.id}>
                  <Card size="sm">
                    <CardContent className="flex items-center justify-between gap-2">
                      <span className="min-w-0 break-all">{request.email}</span>
                      <span className="flex items-center gap-2">
                        <Badge variant="outline">대기 중</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          aria-label={`${request.email} 요청 취소`}
                          onClick={() => run(() => cancelShareRequest(request.id))}
                        >
                          취소
                        </Button>
                      </span>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          공유 요청은 목록의 오너만 보낼 수 있습니다.
        </p>
      )}

      {received.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="received-heading">
          <h2 id="received-heading" className="font-heading text-lg font-semibold">
            받은 요청
          </h2>
          {shared && (
            <p className="text-sm text-muted-foreground">{CANNOT_ACCEPT}</p>
          )}
          <ul className="flex flex-col gap-2">
            {received.map((request) => (
              <li key={request.id}>
                <Card size="sm">
                  <CardContent className="flex flex-col gap-3">
                    <p className="break-words text-sm">
                      <span className="font-medium">{request.requestedByName}</span>{" "}
                      <span className="text-muted-foreground">
                        ({request.requestedByEmail})
                      </span>
                      님이 공유를 요청했습니다.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <AcceptButton
                        request={request}
                        counts={counts}
                        blocked={shared}
                        disabled={isPending}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        aria-label={`${request.requestedByName} 요청 거절`}
                        onClick={() => run(() => declineShareRequest(request.id))}
                      >
                        거절
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SendForm({
  disabled,
  run,
  onSent,
}: {
  disabled: boolean;
  run: Run;
  onSent: () => void;
}) {
  const [email, setEmail] = useState("");

  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => sendShareRequest(email),
          () => {
            setEmail("");
            onSent();
          }
        );
      }}
    >
      <Input
        aria-label="공유할 사람의 이메일"
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder="상대의 이메일"
        maxLength={254}
        className="min-w-48 flex-1"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button type="submit" disabled={disabled || !email.trim()}>
        공유 요청 보내기
      </Button>
    </form>
  );
}

// 되돌릴 수 없는 동작은 확인창을 거친다. AlertDialogAction은 스스로 닫지 않아 열림 상태를 직접 쥔다.
// 실패 이유는 확인창 안에 보인다. 확인창이 열려 있는 동안 뒤의 화면은 가려지기 때문이다.
function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  action,
}: {
  trigger: React.ReactElement;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  action: () => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const confirm = () => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else setOpen(false);
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setError(null);
      }}
    >
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>취소</AlertDialogCancel>
          <Button variant="destructive" disabled={isPending} onClick={confirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AcceptButton({
  request,
  counts,
  blocked,
  disabled,
}: {
  request: ReceivedRequest;
  counts: { supplies: number; vehicles: number } | null;
  blocked: boolean;
  disabled: boolean;
}) {
  return (
    <ConfirmDialog
      trigger={
        <Button
          size="sm"
          disabled={disabled || blocked}
          aria-label={`${request.requestedByName} 요청 수락`}
        >
          수락
        </Button>
      }
      title="수락하면 내 목록이 사라집니다"
      description={
        <>
          내 목록은 {request.requestedByName}님의 목록으로 합쳐지고, 지금 내
          목록은 사라집니다.
          {counts &&
            ` 집 소모품 ${counts.supplies}개와 차량 ${counts.vehicles}대가 지워집니다.`}{" "}
          되돌릴 수 없습니다.
        </>
      }
      confirmLabel="합치고 수락"
      action={() => acceptShareRequest(request.id)}
    />
  );
}

function RemoveButton({ member, disabled }: { member: ListMember; disabled: boolean }) {
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={`${member.displayName} 내보내기`}
        >
          내보내기
        </Button>
      }
      title={`${member.displayName}님을 내보낼까요?`}
      description={
        <>
          {member.displayName}님은 지금 목록의 복사본을 가져가 자기 목록으로
          씁니다. 이후 변경은 서로 보이지 않습니다. 되돌릴 수 없습니다.
        </>
      }
      confirmLabel="내보내기"
      action={() => removeMember(member.userId)}
    />
  );
}

function TransferButton({ member, disabled }: { member: ListMember; disabled: boolean }) {
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={`${member.displayName} 오너 넘기기`}
        >
          오너 넘기기
        </Button>
      }
      title={`${member.displayName}님에게 오너를 넘길까요?`}
      description={
        <>
          나는 게스트가 되어 계속 같이 씁니다. 이제 {member.displayName}님만 사람을
          초대하고 내보낼 수 있습니다. 내가 보낸 대기 중인 공유 요청은 사라집니다.
        </>
      }
      confirmLabel="넘기기"
      action={() => transferOwner(member.userId)}
    />
  );
}

function LeaveButton({ disabled }: { disabled: boolean }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm" disabled={disabled}>
          공유에서 나가기
        </Button>
      }
      title="공유에서 나갈까요?"
      description="나가면 지금 목록의 복사본이 내 목록이 되고, 이후 변경은 서로 보이지 않습니다. 되돌릴 수 없습니다."
      confirmLabel="나가기"
      action={() => leaveShare()}
    />
  );
}
