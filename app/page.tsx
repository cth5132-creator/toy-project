import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/logout-button";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/auth/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24">
      <div className="flex w-full max-w-xl flex-col items-start gap-6">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
          갈 때 됐다
        </h1>
        <p className="text-lg text-muted-foreground">
          {profile?.display_name || "이름 없음"} 님으로 로그인했습니다.
        </p>
        <LogoutButton />
      </div>
    </main>
  );
}
