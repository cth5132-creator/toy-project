"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";

import {
  addSupply,
  deleteSupply,
  renameSupply,
  setSupplyStatus,
  type ActionResult,
} from "@/app/actions";
import {
  AlertDialog,
  AlertDialogAction,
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { STATUS_LABEL, type Supply, type SupplyStatus } from "@/lib/supplies";

const ACTIONS: { status: SupplyStatus; label: string }[] = [
  { status: "order_needed", label: "주문 필요" },
  { status: "ordered", label: "주문 완료" },
  { status: "sufficient", label: "교체 완료" },
];

const BADGE_VARIANT: Record<SupplyStatus, "destructive" | "default" | "secondary"> = {
  order_needed: "destructive",
  ordered: "default",
  sufficient: "secondary",
};

const formatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function SupplyList({ supplies }: { supplies: Supply[] }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult>, onDone?: () => void) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else onDone?.();
    });
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <AddForm disabled={isPending} onAdd={(name, done) => run(() => addSupply(name), done)} />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {supplies.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>아직 항목이 없습니다</EmptyTitle>
            <EmptyDescription>
              위 입력란에 치약, 정수기 필터처럼 관리할 물건의 이름을 적어 첫 항목을 추가해 보세요.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {supplies.map((supply) => (
            <SupplyItem
              key={supply.id}
              supply={supply}
              disabled={isPending}
              run={run}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddForm({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: (name: string, done: () => void) => void;
}) {
  const [name, setName] = useState("");

  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name, () => setName(""));
      }}
    >
      <Input
        aria-label="새 항목 이름"
        placeholder="새 항목 이름 (예: 치약)"
        maxLength={100}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" disabled={disabled || !name.trim()}>
        <PlusIcon data-icon="inline-start" />
        추가
      </Button>
    </form>
  );
}

function SupplyItem({
  supply,
  disabled,
  run,
}: {
  supply: Supply;
  disabled: boolean;
  run: (action: () => Promise<ActionResult>, onDone?: () => void) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(supply.name);

  return (
    <li>
      <Card size="sm">
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            {editing ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => renameSupply(supply.id, draft), () => setEditing(false));
                }}
              >
                <Input
                  aria-label="항목 이름"
                  maxLength={100}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  autoFocus
                />
                <Button type="submit" disabled={disabled || !draft.trim()}>
                  저장
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDraft(supply.name);
                    setEditing(false);
                  }}
                >
                  취소
                </Button>
              </form>
            ) : (
              <>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-medium break-words">{supply.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {supply.lastChangedByName} ·{" "}
                    {formatter.format(new Date(supply.lastChangedAt))}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Badge variant={BADGE_VARIANT[supply.status]}>
                    {STATUS_LABEL[supply.status]}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${supply.name} 이름 수정`}
                    onClick={() => {
                      setDraft(supply.name);
                      setEditing(true);
                    }}
                  >
                    <PencilIcon />
                  </Button>
                  <DeleteButton
                    name={supply.name}
                    onDelete={() => run(() => deleteSupply(supply.id))}
                  />
                </div>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {ACTIONS.map(({ status, label }) => (
              <Button
                key={status}
                variant={status === supply.status ? "secondary" : "outline"}
                size="sm"
                disabled={disabled || status === supply.status}
                onClick={() => run(() => setSupplyStatus(supply.id, status))}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </li>
  );
}

function DeleteButton({
  name,
  onDelete,
}: {
  name: string;
  onDelete: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={`${name} 삭제`} />
        }
      >
        <Trash2Icon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>“{name}” 항목을 삭제할까요?</AlertDialogTitle>
          <AlertDialogDescription>
            삭제하면 되돌릴 수 없습니다. 배우자의 목록에서도 함께 사라집니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDelete}>
            삭제
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
