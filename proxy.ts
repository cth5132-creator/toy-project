import { type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * 아래를 제외한 모든 요청 경로에서 실행한다.
     * - _next/static, _next/image
     * - favicon.ico, manifest.webmanifest(로그인 전에도 설치 정보를 읽어야 한다)
     * - .well-known(안드로이드 앱 도메인 확인용 assetlinks.json 등)
     * - download 페이지와 .apk 파일(로그인 전에 앱을 설치한다)
     * - 이미지 파일(.svg, .png, .jpg, .jpeg, .gif, .webp)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|\\.well-known/|download$|.*\\.apk$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
