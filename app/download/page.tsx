import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "앱 설치 | 갈 때 됐다",
};

const APK_PATH = "/galttae.apk";

export default function DownloadPage() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <h1 className="text-center font-heading text-xl font-medium">
          갈 때 됐다 앱 설치
        </h1>

        <Card>
          <CardHeader>
            <CardTitle>안드로이드</CardTitle>
            <CardDescription>APK 파일을 내려받아 설치합니다.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <a
              href={APK_PATH}
              download="galttae.apk"
              className={buttonVariants({ className: "w-full" })}
            >
              APK 내려받기
            </a>
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>내려받은 파일을 엽니다.</li>
              <li>
                &ldquo;출처를 알 수 없는 앱 설치&rdquo;를 물으면 허용합니다.
              </li>
              <li>
                Play 프로텍트 경고가 나오면 &ldquo;그래도 설치&rdquo;를
                누릅니다.
              </li>
              <li>홈 화면의 &ldquo;갈 때 됐다&rdquo; 아이콘으로 엽니다.</li>
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>아이폰</CardTitle>
            <CardDescription>
              Safari에서 홈 화면에 추가하면 앱처럼 쓸 수 있습니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>Safari로 이 사이트의 첫 화면을 엽니다.</li>
              <li>아래쪽 공유 버튼을 누릅니다.</li>
              <li>&ldquo;홈 화면에 추가&rdquo;를 누릅니다.</li>
              <li>
                홈 화면의 아이콘으로 열고, 처음 한 번은 다시 로그인합니다.
              </li>
            </ol>
          </CardContent>
        </Card>

        <div className="text-center text-sm">
          <Link href="/auth/login" className="underline underline-offset-4">
            웹에서 바로 쓰기
          </Link>
        </div>
      </div>
    </div>
  );
}
