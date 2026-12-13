"use client";

import { useState, useTransition } from "react";

import {
  dismissOwnerNotice,
  dismissRemovedNotice,
} from "@/app/share-actions";
import type { ActionResult } from "@/app/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// 한 번만 보이는 공유 안내. 확인하면 서버에서도 지운다.
function Notice({
  title,
  body,
  dismiss,
}: {
  title: string;
  body: string;
  dismiss: () => Promise<ActionResult>;
}) {
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (hidden) return null;

  const confirm = () => {
    setError(null);
    startTransition(async () => {
      const result = await dismiss();
      if (result.error) setError(result.error);
      else setHidden(true);
    });
  };

  return (
    <Alert role="status">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{body}</p>
        {error && <p className="text-destructive">{error}</p>}
        <Button
          className="mt-2"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={confirm}
        >
          확인
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// 오너가 나를 내보냈을 때 한 번만 보이는 안내.
export function RemovedNotice({ removedBy }: { removedBy: string }) {
  return (
    <Notice
      title={`${removedBy}님이 공유에서 내보냈습니다`}
      body="내보내진 시점의 복사본이 내 목록입니다. 이후 변경은 서로 보이지 않습니다."
      dismiss={dismissRemovedNotice}
    />
  );
}

// 오너 자리를 넘겨받았을 때 한 번만 보이는 안내.
export function OwnerNotice({ from }: { from: string }) {
  return (
    <Notice
      title={`${from}님이 오너를 넘겼습니다`}
      body="이제 내가 오너입니다. 사람을 초대하고 내보낼 수 있습니다."
      dismiss={dismissOwnerNotice}
    />
  );
}
