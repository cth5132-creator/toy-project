"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";

import type { ActionResult } from "@/app/actions";
import {
  addVehicle,
  addVehicleItem,
  deleteVehicle,
  deleteVehicleItem,
  renameVehicle,
  replaceVehicleItem,
  setVehicleItemStatus,
  updateMileage,
  updateVehicleItem,
} from "@/app/vehicle-actions";
import {
  BADGE_VARIANT,
  DUE_BORDER,
  DeleteButton,
  formatDay,
  formatter,
  STATUS_ACTIONS,
  type Run,
} from "@/components/supply-list";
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
import { cn } from "cn";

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
import { UNIT_LABEL, type CycleUnit, type DueState } from "@/lib/replacement";
import { STATUS_LABEL } from "@/lib/supplies";
import {
  MAX_VEHICLES,
  sortVehicleItems,
  vehicleItemDue,
  type ItemInput,
  type Vehicle,
  type VehicleItem,
} from "@/lib/vehicles";

const DUE_LABEL: Record<DueState, string> = {
  soon: "교체 임박",
  overdue: "교체 시기 지남",
};

const km = (value: number) => `${value.toLocaleString("ko-KR")}km`;

export function VehicleList({
  vehicles,
  today,
}: {
  vehicles: Vehicle[];
  today: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run: Run = (action, onDone) => {
    setError(null);
    startTransition(async () => {
      const result: ActionResult = await action();
      if (result.error) setError(result.error);
      else onDone?.();
    });
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <AddVehicleForm
        disabled={isPending}
        full={vehicles.length >= MAX_VEHICLES}
        run={run}
      />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {vehicles.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>아직 차량이 없습니다</EmptyTitle>
            <EmptyDescription>
              위에 차량 이름과 현재 주행거리를 적어 추가하면 엔진오일, 타이어,
              와이퍼가 기본 항목으로 함께 만들어집니다.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-6">
          {vehicles.map((vehicle) => (
            <VehicleSection
              key={vehicle.id}
              vehicle={vehicle}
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

function AddVehicleForm({
  disabled,
  full,
  run,
}: {
  disabled: boolean;
  full: boolean;
  run: Run;
}) {
  const [name, setName] = useState("");
  const [mileage, setMileage] = useState("");

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => addVehicle({ name, mileage }),
          () => {
            setName("");
            setMileage("");
          },
        );
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="새 차량 이름"
          placeholder="새 차량 이름 (예: 아반떼)"
          maxLength={50}
          className="min-w-40 flex-1"
          disabled={full}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          aria-label="새 차량 현재 주행거리"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="현재 km"
          className="w-32"
          disabled={full}
          value={mileage}
          onChange={(e) => setMileage(e.target.value)}
        />
        <Button type="submit" disabled={disabled || full || !name.trim()}>
          <PlusIcon data-icon="inline-start" />
          차량 추가
        </Button>
      </div>
      {full && (
        <p className="text-sm text-muted-foreground">
          차량은 {MAX_VEHICLES}대까지 추가할 수 있습니다. 한 대를 지운 뒤 다시
          추가해 주세요.
        </p>
      )}
    </form>
  );
}

function VehicleSection({
  vehicle,
  today,
  disabled,
  run,
}: {
  vehicle: Vehicle;
  today: string;
  disabled: boolean;
  run: Run;
}) {
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(vehicle.name);
  const [adding, setAdding] = useState(false);

  const items = sortVehicleItems(vehicle.items, vehicle.mileage, today);

  return (
    <li>
      <Card>
        <CardContent className="flex flex-col gap-4">
          {renaming ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () => renameVehicle(vehicle.id, nameDraft),
                  () => setRenaming(false),
                );
              }}
            >
              <Input
                aria-label="차량 이름"
                maxLength={50}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                autoFocus
              />
              <Button type="submit" disabled={disabled || !nameDraft.trim()}>
                저장
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenaming(false)}
              >
                취소
              </Button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold break-words">
                {vehicle.name}
              </h2>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${vehicle.name} 이름 수정`}
                  onClick={() => {
                    setNameDraft(vehicle.name);
                    setRenaming(true);
                  }}
                >
                  <PencilIcon />
                </Button>
                <DeleteButton
                  name={vehicle.name}
                  kind="차량을"
                  warning="이 차량의 항목도 함께 사라집니다. "
                  onDelete={() => run(() => deleteVehicle(vehicle.id))}
                />
              </div>
            </div>
          )}

          <MileageForm vehicle={vehicle} disabled={disabled} run={run} />

          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <VehicleItemRow
                key={item.id}
                item={item}
                mileage={vehicle.mileage}
                today={today}
                disabled={disabled}
                run={run}
              />
            ))}
          </ul>

          {adding ? (
            <ItemForm
              idPrefix={`add-${vehicle.id}`}
              initial={EMPTY_ITEM}
              today={today}
              disabled={disabled}
              submitLabel="추가"
              showLast
              onCancel={() => setAdding(false)}
              onSubmit={(input) =>
                run(
                  () => addVehicleItem(vehicle.id, input),
                  () => setAdding(false),
                )
              }
            />
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => setAdding(true)}
            >
              <PlusIcon data-icon="inline-start" />
              항목 추가
            </Button>
          )}
        </CardContent>
      </Card>
    </li>
  );
}

// 숫자만 고쳐 저장한다. 값이 바뀌어 다시 내려오면 입력란도 새 값으로 다시 만든다.
function MileageForm({
  vehicle,
  disabled,
  run,
}: {
  vehicle: Vehicle;
  disabled: boolean;
  run: Run;
}) {
  return (
    <form
      key={`${vehicle.mileage}-${vehicle.mileageUpdatedAt}`}
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        // 입력란에 보이는 값을 그대로 보낸다. 값을 따로 들고 있으면 다시 만들어진 입력란과 어긋난다.
        const value = String(
          new FormData(e.currentTarget).get("mileage") ?? "",
        );
        run(() => updateMileage(vehicle.id, value));
      }}
    >
      <Label htmlFor={`mileage-${vehicle.id}`}>현재 주행거리 (km)</Label>
      <div className="flex gap-2">
        <Input
          id={`mileage-${vehicle.id}`}
          name="mileage"
          type="number"
          inputMode="numeric"
          min={0}
          className="w-40"
          defaultValue={vehicle.mileage}
        />
        <Button type="submit" variant="secondary" disabled={disabled}>
          저장
        </Button>
      </div>
      <span className="text-sm text-muted-foreground">
        {vehicle.mileageUpdatedByName} ·{" "}
        {formatter.format(new Date(vehicle.mileageUpdatedAt))} 갱신
      </span>
    </form>
  );
}

const EMPTY_ITEM: ItemInput = {
  name: "",
  kmEnabled: false,
  km: "",
  dateEnabled: false,
  dateValue: "",
  dateUnit: "month",
  lastReplacedOn: "",
  lastReplacedKm: "",
};

function itemToInput(item: VehicleItem): ItemInput {
  return {
    name: item.name,
    kmEnabled: item.cycleKm !== null,
    km: item.cycleKm === null ? "" : String(item.cycleKm),
    dateEnabled: item.cycleValue !== null,
    dateValue: item.cycleValue === null ? "" : String(item.cycleValue),
    dateUnit: item.cycleUnit ?? "month",
    // 마지막 교체는 교체 이력에서 다룬다. 수정 폼에는 입력란이 없다.
    lastReplacedOn: "",
    lastReplacedKm: "",
  };
}

// 추가와 수정에 같이 쓴다. 주행거리 주기와 날짜 교체 주기를 각각 체크해서 켠다.
// 마지막 교체일·주행거리는 추가할 때만 받고 첫 교체 기록이 된다. 비워 둘 수 있다.
function ItemForm({
  idPrefix,
  initial,
  today,
  disabled,
  submitLabel,
  showLast,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial: ItemInput;
  today: string;
  disabled: boolean;
  submitLabel: string;
  showLast: boolean;
  onSubmit: (input: ItemInput) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<ItemInput>(initial);
  const set = (patch: Partial<ItemInput>) => setDraft({ ...draft, ...patch });

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft);
      }}
    >
      <Input
        aria-label="항목 이름"
        placeholder="항목 이름 (예: 엔진오일)"
        maxLength={100}
        value={draft.name}
        onChange={(e) => set({ name: e.target.value })}
        autoFocus
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            id={`${idPrefix}-km-enabled`}
            type="checkbox"
            className="size-4 accent-primary"
            checked={draft.kmEnabled}
            onChange={(e) => set({ kmEnabled: e.target.checked })}
          />
          <Label htmlFor={`${idPrefix}-km-enabled`}>주행거리로 교체</Label>
        </div>
        {draft.kmEnabled && (
          <div className="flex items-center gap-2">
            <Input
              aria-label="주행거리 주기 (km)"
              type="number"
              inputMode="numeric"
              min={1}
              required
              placeholder="예: 10000"
              className="w-32"
              value={draft.km}
              onChange={(e) => set({ km: e.target.value })}
            />
            <span className="text-sm">km마다</span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            id={`${idPrefix}-date-enabled`}
            type="checkbox"
            className="size-4 accent-primary"
            checked={draft.dateEnabled}
            onChange={(e) => set({ dateEnabled: e.target.checked })}
          />
          <Label htmlFor={`${idPrefix}-date-enabled`}>기간으로 교체</Label>
        </div>
        {draft.dateEnabled && (
          <div className="flex gap-2">
            <Input
              aria-label="교체 주기"
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              required
              placeholder="예: 12"
              className="w-24"
              value={draft.dateValue}
              onChange={(e) => set({ dateValue: e.target.value })}
            />
            <NativeSelect
              aria-label="교체 주기 단위"
              value={draft.dateUnit}
              onChange={(e) => set({ dateUnit: e.target.value })}
            >
              {(Object.keys(UNIT_LABEL) as CycleUnit[]).map((unit) => (
                <NativeSelectOption key={unit} value={unit}>
                  {UNIT_LABEL[unit]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      {showLast && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor={`${idPrefix}-last-on`}>
              마지막 교체일 (모르면 비워 두세요)
            </Label>
            <Input
              id={`${idPrefix}-last-on`}
              type="date"
              max={today}
              value={draft.lastReplacedOn}
              onChange={(e) => set({ lastReplacedOn: e.target.value })}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${idPrefix}-last-km`}>
              마지막 교체 주행거리 (km)
            </Label>
            <Input
              id={`${idPrefix}-last-km`}
              type="number"
              inputMode="numeric"
              min={0}
              className="w-40"
              value={draft.lastReplacedKm}
              onChange={(e) => set({ lastReplacedKm: e.target.value })}
            />
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={disabled || !draft.name.trim()}>
          {submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          취소
        </Button>
      </div>
    </form>
  );
}

function VehicleItemRow({
  item,
  mileage,
  today,
  disabled,
  run,
}: {
  item: VehicleItem;
  mileage: number;
  today: string;
  disabled: boolean;
  run: Run;
}) {
  const [editing, setEditing] = useState(false);
  const due = vehicleItemDue(item, mileage, today);
  const hasRecord =
    item.lastReplacedOn !== null || item.lastReplacedKm !== null;

  if (editing) {
    return (
      <li>
        <ItemForm
          idPrefix={`edit-${item.id}`}
          initial={itemToInput(item)}
          today={today}
          disabled={disabled}
          submitLabel="저장"
          showLast={false}
          onCancel={() => setEditing(false)}
          onSubmit={(input) =>
            run(
              () => updateVehicleItem(item.id, input),
              () => setEditing(false),
            )
          }
        />
      </li>
    );
  }

  // 계산할 수 있는 기준이 하나도 없으면 한 줄로 입력을 안내하고,
  // 한 기준만 계산되면 계산되지 않는 기준만 따로 알린다.
  const nothingToShow =
    !due.km && !due.date && (due.kmMissing || due.dateMissing);

  return (
    <li
      data-due={due.overall ?? undefined}
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-3",
        due.overall && DUE_BORDER[due.overall],
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-medium break-words">{item.name}</span>
          <span className="text-sm text-muted-foreground">
            {item.lastChangedByName} ·{" "}
            {formatter.format(new Date(item.lastChangedAt))}
          </span>
          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            {due.km && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  다음 교체 {km(due.km.due)}
                  {due.km.remaining >= 0
                    ? ` (남은 ${km(due.km.remaining)})`
                    : ` (${km(-due.km.remaining)} 지남)`}
                </span>
                {due.km.state && (
                  <Badge
                    variant={
                      due.km.state === "overdue" ? "destructive" : "outline"
                    }
                  >
                    {DUE_LABEL[due.km.state]}
                  </Badge>
                )}
              </span>
            )}
            {due.date && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>다음 교체 {formatDay(due.date.due, today)}</span>
                {due.date.state && (
                  <Badge
                    variant={
                      due.date.state === "overdue" ? "destructive" : "outline"
                    }
                  >
                    {DUE_LABEL[due.date.state]}
                  </Badge>
                )}
              </span>
            )}
            {nothingToShow ? (
              <span>마지막 교체를 입력해 주세요</span>
            ) : (
              <>
                {due.kmMissing && <span>주행거리 기준 교체 기록 없음</span>}
                {due.dateMissing && <span>날짜 기준 교체 기록 없음</span>}
              </>
            )}
            {hasRecord && (
              <span>
                마지막 교체{" "}
                {[
                  item.lastReplacedKm !== null ? km(item.lastReplacedKm) : null,
                  item.lastReplacedOn
                    ? formatDay(item.lastReplacedOn, today)
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant={BADGE_VARIANT[item.status]}>
            {STATUS_LABEL[item.status]}
          </Badge>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${item.name} 수정`}
            onClick={() => setEditing(true)}
          >
            <PencilIcon />
          </Button>
          <DeleteButton
            name={item.name}
            onDelete={() => run(() => deleteVehicleItem(item.id))}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {STATUS_ACTIONS.map(({ status, label }) => (
          <Button
            key={status}
            variant={status === item.status ? "secondary" : "outline"}
            size="sm"
            disabled={disabled || status === item.status}
            onClick={() => run(() => setVehicleItemStatus(item.id, status))}
          >
            {label}
          </Button>
        ))}
        {item.cycleKm !== null ? (
          <ReplaceDialog
            item={item}
            mileage={mileage}
            disabled={disabled}
            run={run}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => run(() => replaceVehicleItem(item.id, null))}
          >
            교체 완료
          </Button>
        )}
      </div>
      <ReplacementHistory
        owner={{ kind: "vehicle", id: item.id }}
        records={item.records}
        withKm
        today={today}
        disabled={disabled}
        run={run}
      />
    </li>
  );
}

// 주행거리 주기가 있는 항목의 교체 완료. 현재 주행거리를 미리 채워 확인받는다.
function ReplaceDialog({
  item,
  mileage,
  disabled,
  run,
}: {
  item: VehicleItem;
  mileage: number;
  disabled: boolean;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(mileage));

  // AlertDialogAction은 스스로 닫지 않으므로 확인할 때 직접 닫는다.
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(String(mileage));
        setOpen(next);
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="outline" size="sm" disabled={disabled} />}
      >
        교체 완료
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>“{item.name}” 교체 완료</AlertDialogTitle>
          <AlertDialogDescription>
            교체한 때의 주행거리를 확인해 주세요. 날짜는 오늘로 기록됩니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-1">
          <Label htmlFor={`replace-km-${item.id}`}>교체 주행거리 (km)</Label>
          <Input
            id={`replace-km-${item.id}`}
            type="number"
            inputMode="numeric"
            min={0}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              run(() => replaceVehicleItem(item.id, value));
            }}
          >
            확인
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
