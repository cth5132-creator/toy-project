"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";

import {
  addSupply,
  deleteSupply,
  replaceSupply,
  setSupplyStatus,
  updateSupply,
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
import { ReplacementHistory } from "@/components/replacement-history";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  dueState,
  UNIT_LABEL,
  type CycleInput,
  type CycleUnit,
  type DueState,
} from "@/lib/replacement";
import {
  STATUS_LABEL,
  supplyNextDue,
  type Supply,
  type SupplyStatus,
} from "@/lib/supplies";

export type Run = (
  action: () => Promise<ActionResult>,
  onDone?: () => void,
) => void;

export const STATUS_ACTIONS: { status: SupplyStatus; label: string }[] = [
  { status: "order_needed", label: "주문 필요" },
  { status: "ordered", label: "주문 완료" },
  // 실수 복구용. 교체 완료와 달리 마지막 교체일을 바꾸지 않는다.
  { status: "sufficient", label: "충분함으로" },
];

export const BADGE_VARIANT: Record<
  SupplyStatus,
  "destructive" | "default" | "secondary"
> = {
  order_needed: "destructive",
  ordered: "default",
  sufficient: "secondary",
};

// 교체가 다가온 항목의 카드 강조. 지남이 임박보다 강하다. 색은 semantic token만 쓰고,
// 색에만 기대지 않도록 기존 "교체 임박"·"교체 시기 지남" 배지 글자가 함께 있다.
export const DUE_CARD: Record<DueState, string> = {
  soon: "ring-2 ring-primary bg-primary/10",
  overdue: "ring-2 ring-destructive/70 bg-destructive/5",
};

export const DUE_BORDER: Record<DueState, string> = {
  soon: "border-primary bg-primary/10",
  overdue: "border-destructive/70 bg-destructive/5",
};

export const formatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

// "YYYY-MM-DD"를 "3월 10일"로. 올해가 아니면 연도를 붙인다.
export function formatDay(date: string, today: string) {
  const [y, m, d] = date.split("-").map(Number);
  const prefix = date.slice(0, 4) === today.slice(0, 4) ? "" : `${y}년 `;
  return `${prefix}${m}월 ${d}일`;
}

const EMPTY_CYCLE = (today: string): CycleInput => ({
  value: "",
  unit: "month",
  date: today,
});

export function SupplyList({
  supplies,
  today,
}: {
  supplies: Supply[];
  today: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run: Run = (action, onDone) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else onDone?.();
    });
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <AddForm disabled={isPending} today={today} run={run} />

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
              위 입력란에 치약, 정수기 필터처럼 관리할 물건의 이름을 적어 첫
              항목을 추가해 보세요.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {supplies.map((supply) => (
            <SupplyItem
              key={supply.id}
              supply={supply}
              today={today}
              disabled={isPending}
              run={run}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

// 교체 주기가 필요한 항목만 체크해서 입력한다. 체크하지 않으면 주기 없는 항목이다.
function CycleFields({
  idPrefix,
  enabled,
  onEnabledChange,
  value,
  today,
  onChange,
  showDate,
}: {
  idPrefix: string;
  enabled: boolean;
  onEnabledChange: (next: boolean) => void;
  value: CycleInput;
  today: string;
  onChange: (next: CycleInput) => void;
  // 마지막 교체일은 항목을 추가할 때만 받는다. 첫 교체 기록이 되고, 수정 때는 이력에서 다룬다.
  showDate: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-enabled`}
          type="checkbox"
          className="size-4 accent-primary"
          checked={enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
        />
        <Label htmlFor={`${idPrefix}-enabled`}>정기적으로 교체하는 항목</Label>
      </div>
      {enabled && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor={`${idPrefix}-cycle`}>교체 주기</Label>
            <div className="flex gap-2">
              <Input
                id={`${idPrefix}-cycle`}
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                required
                placeholder="예: 3"
                className="w-24"
                value={value.value}
                onChange={(e) => onChange({ ...value, value: e.target.value })}
              />
              <NativeSelect
                aria-label="교체 주기 단위"
                value={value.unit}
                onChange={(e) => onChange({ ...value, unit: e.target.value })}
              >
                {(Object.keys(UNIT_LABEL) as CycleUnit[]).map((unit) => (
                  <NativeSelectOption key={unit} value={unit}>
                    {UNIT_LABEL[unit]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          {showDate && (
            <div className="grid gap-1">
              <Label htmlFor={`${idPrefix}-date`}>
                마지막 교체일 (모르면 비워 두세요)
              </Label>
              <Input
                id={`${idPrefix}-date`}
                type="date"
                max={today}
                value={value.date}
                onChange={(e) => onChange({ ...value, date: e.target.value })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 체크를 끈 항목은 주기를 비운 것으로 보낸다.
function cycleToSend(enabled: boolean, cycle: CycleInput): CycleInput {
  return enabled ? cycle : { ...cycle, value: "" };
}

function AddForm({
  disabled,
  today,
  run,
}: {
  disabled: boolean;
  today: string;
  run: Run;
}) {
  const [name, setName] = useState("");
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [cycle, setCycle] = useState<CycleInput>(EMPTY_CYCLE(today));

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        run(
          () => addSupply(name, cycleToSend(cycleEnabled, cycle)),
          () => {
            setName("");
            setCycleEnabled(false);
            setCycle(EMPTY_CYCLE(today));
          },
        );
      }}
    >
      <div className="flex gap-2">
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
      </div>
      <CycleFields
        idPrefix="add"
        enabled={cycleEnabled}
        onEnabledChange={setCycleEnabled}
        value={cycle}
        today={today}
        onChange={setCycle}
        showDate
      />
    </form>
  );
}

function SupplyItem({
  supply,
  today,
  disabled,
  run,
}: {
  supply: Supply;
  today: string;
  disabled: boolean;
  run: Run;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(supply.name);
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [cycleDraft, setCycleDraft] = useState<CycleInput>(EMPTY_CYCLE(today));

  const nextDue = supplyNextDue(supply);
  const due = dueState(nextDue, today);

  const startEditing = () => {
    setDraft(supply.name);
    setCycleEnabled(supply.cycleValue !== null);
    setCycleDraft({
      value: supply.cycleValue === null ? "" : String(supply.cycleValue),
      unit: supply.cycleUnit ?? "month",
      date: "",
    });
    setEditing(true);
  };

  return (
    <li>
      <Card
        size="sm"
        data-due={due ?? undefined}
        className={due ? DUE_CARD[due] : undefined}
      >
        <CardContent className="flex flex-col gap-3">
          {editing ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () =>
                    updateSupply(
                      supply.id,
                      draft,
                      cycleToSend(cycleEnabled, cycleDraft),
                    ),
                  () => setEditing(false),
                );
              }}
            >
              <Input
                aria-label="항목 이름"
                maxLength={100}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoFocus
              />
              <CycleFields
                idPrefix={`edit-${supply.id}`}
                enabled={cycleEnabled}
                onEnabledChange={setCycleEnabled}
                value={cycleDraft}
                today={today}
                onChange={setCycleDraft}
                showDate={false}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={disabled || !draft.trim()}>
                  저장
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(false)}
                >
                  취소
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-medium break-words">{supply.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {supply.lastChangedByName} ·{" "}
                    {formatter.format(new Date(supply.lastChangedAt))}
                  </span>
                  {(nextDue ||
                    supply.lastReplacedOn ||
                    supply.cycleValue !== null) && (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      {nextDue && (
                        <span>다음 교체 {formatDay(nextDue, today)}</span>
                      )}
                      {due && (
                        <Badge
                          variant={
                            due === "overdue" ? "destructive" : "outline"
                          }
                        >
                          {due === "overdue" ? "교체 시기 지남" : "교체 임박"}
                        </Badge>
                      )}
                      {supply.lastReplacedOn ? (
                        <span>
                          마지막 교체 {formatDay(supply.lastReplacedOn, today)}
                        </span>
                      ) : (
                        <span>마지막 교체를 입력해 주세요</span>
                      )}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Badge variant={BADGE_VARIANT[supply.status]}>
                    {STATUS_LABEL[supply.status]}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${supply.name} 수정`}
                    onClick={startEditing}
                  >
                    <PencilIcon />
                  </Button>
                  <DeleteButton
                    name={supply.name}
                    onDelete={() => run(() => deleteSupply(supply.id))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {STATUS_ACTIONS.map(({ status, label }) => (
                  <Button
                    key={status}
                    variant={status === supply.status ? "secondary" : "outline"}
                    size="sm"
                    disabled={disabled || status === supply.status}
                    onClick={() =>
                      run(() => setSupplyStatus(supply.id, status))
                    }
                  >
                    {label}
                  </Button>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => run(() => replaceSupply(supply.id))}
                >
                  교체 완료
                </Button>
              </div>
              <ReplacementHistory
                owner={{ kind: "supply", id: supply.id }}
                records={supply.records}
                withKm={false}
                today={today}
                disabled={disabled}
                run={run}
              />
            </>
          )}
        </CardContent>
      </Card>
    </li>
  );
}

export function DeleteButton({
  name,
  kind = "항목을",
  warning = "",
  onDelete,
}: {
  name: string;
  kind?: string;
  warning?: string;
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
          <AlertDialogTitle>
            “{name}” {kind} 삭제할까요?
          </AlertDialogTitle>
          <AlertDialogDescription>
            삭제하면 되돌릴 수 없습니다. {warning}같이 쓰는 사람이 있으면 그
            사람의 화면에서도 사라집니다.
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
