"use client";

import { useState, useTransition } from "react";

import { dismissRemovedNotice } from "@/app/share-actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// 오너가 나를 내보냈을 때 한 번만 보이는 안내. 확인하면 서버에서도 지운다.
export function RemovedNotice({ removedBy }: { removedBy: string }) {
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (hidden) return null;

  const dismiss = () => {
    setError(null);
    startTransition(async () => {
      const result = await dismissRemovedNotice();
      if (result.error) setError(result.error);
      else setHidden(true);
    });
  };

  return (
    <Alert role="status">
      <AlertTitle>{removedBy}님이 공유에서 내보냈습니다</AlertTitle>
      <AlertDescription>
        <p>
          내보내진 시점의 복사본이 내 목록입니다. 이후 변경은 서로 보이지 않습니다.
        </p>
        {error && <p className="text-destructive">{error}</p>}
        <Button
          className="mt-2"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={dismiss}
        >
          확인
        </Button>
      </AlertDescription>
    </Alert>
  );
}
