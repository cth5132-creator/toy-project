"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [
  { href: "/", label: "집" },
  { href: "/vehicles", label: "차량" },
];

// 탭은 주소로 구분한다. 새로 고쳐도 보던 탭에 머문다.
export function AppNav() {
  const pathname = usePathname();
  const active = pathname.startsWith("/vehicles") ? "/vehicles" : "/";

  return (
    <Tabs value={active}>
      <TabsList aria-label="목록 종류">
        {TABS.map(({ href, label }) => (
          <TabsTrigger
            key={href}
            value={href}
            nativeButton={false}
            render={<Link href={href} />}
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
