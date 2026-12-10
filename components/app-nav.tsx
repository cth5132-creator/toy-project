"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DueCounts } from "@/lib/due-counts";

const TABS = [
  { href: "/", label: "집", key: "home" },
  { href: "/vehicles", label: "차량", key: "vehicles" },
] as const;

// 탭은 주소로 구분한다. 새로 고쳐도 보던 탭에 머문다.
// 탭 이름 옆에는 그 탭의 교체가 다가온 항목 수를 붙인다. 없으면 붙이지 않는다.
export function AppNav({ dueCounts }: { dueCounts: DueCounts }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/vehicles") ? "/vehicles" : "/";

  return (
    <Tabs value={active}>
      <TabsList aria-label="목록 종류">
        {TABS.map(({ href, label, key }) => {
          const count = dueCounts[key];
          return (
            <TabsTrigger
              key={href}
              value={href}
              nativeButton={false}
              render={<Link href={href} />}
            >
              {label}
              {count !== null && count > 0 && (
                <>
                  <Badge variant="destructive" aria-hidden="true">
                    {count}
                  </Badge>
                  <span className="sr-only">, 교체가 다가온 항목 {count}건</span>
                </>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
