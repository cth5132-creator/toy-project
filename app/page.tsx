import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/logout-button";
import { SupplyList } from "@/components/supply-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createClient } from "@/lib/supabase/server";
import { todayInSeoul } from "@/lib/replacement";
import { sortSupplies, toSupply } from "@/lib/supplies";

export default async function Home() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/auth/login");

  const [{ data: profile }, { data: rows, error }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("supplies")
      .select(
        "id, name, status, last_changed_by_name, last_changed_at, cycle_value, cycle_unit, last_replaced_on"
      ),
  ]);

  const today = todayInSeoul();

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            갈 때 됐다
          </h1>
          <p className="text-sm text-muted-foreground">
            집 소모품 · {profile?.display_name || "이름 없음"} 님
          </p>
        </div>
        <LogoutButton />
      </header>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>목록을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>
            잠시 뒤 화면을 새로 고쳐 주세요.
          </AlertDescription>
        </Alert>
      ) : (
        <SupplyList
          supplies={sortSupplies((rows ?? []).map(toSupply), today)}
          today={today}
        />
      )}
    </main>
  );
}
