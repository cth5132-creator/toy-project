"use client";

import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import {
  addReplacementRecord,
  deleteReplacementRecord,
  type RecordOwner,
} from "@/app/record-actions";
import { DeleteButton, formatDay, type Run } from "@/components/supply-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sortRecords, type ReplacementRecord } from "@/lib/replacement-history";

const km = (value: number) => `${value.toLocaleString("ko-KR")}km`;

// 항목의 교체 이력. 기본은 접혀 있고, 펼치면 최근 기록이 위에 온다.
// 마지막 교체는 가장 최근 기록에서 정해지므로 잘못 들어간 기록은 여기서 지운다.
export function ReplacementHistory({
  owner,
  records,
  withKm,
  today,
  disabled,
  run,
}: {
  owner: RecordOwner;
  records: ReplacementRecord[];
  withKm: boolean;
  today: string;
  disabled: boolean;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [kmValue, setKmValue] = useState("");
  const panelId = `history-${owner.id}`;
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <Chevron data-icon="inline-start" />
        교체 이력 ({records.length}건)
      </Button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3">
          {records.length === 0 ? (
            <p className="text-sm text-muted-foreground">아직 교체 기록이 없습니다</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {sortRecords(records).map((record) => (
                <li
                  key={record.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="flex min-w-0 flex-wrap gap-x-2 break-words">
                    <span className="font-medium">{formatDay(record.replacedOn, today)}</span>
                    {record.replacedKm !== null && <span>{km(record.replacedKm)}</span>}
                    <span className="text-muted-foreground">{record.recordedByName}</span>
                  </span>
                  <DeleteButton
                    name={`${formatDay(record.replacedOn, today)} 교체`}
                    kind="기록을"
                    warning="마지막 교체와 다음 교체 시기가 다시 계산됩니다. "
                    onDelete={() => run(() => deleteReplacementRecord(record.id))}
                  />
                </li>
              ))}
            </ul>
          )}

          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => addReplacementRecord(owner, { date, km: kmValue }),
                () => {
                  setDate(today);
                  setKmValue("");
                }
              );
            }}
          >
            <div className="grid gap-1">
              <Label htmlFor={`${panelId}-date`}>교체한 날짜</Label>
              <Input
                id={`${panelId}-date`}
                type="date"
                max={today}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            {withKm && (
              <div className="grid gap-1">
                <Label htmlFor={`${panelId}-km`}>교체 주행거리 (km)</Label>
                <Input
                  id={`${panelId}-km`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  className="w-36"
                  value={kmValue}
                  onChange={(e) => setKmValue(e.target.value)}
                />
              </div>
            )}
            <Button type="submit" variant="outline" size="sm" disabled={disabled}>
              기록 추가
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
