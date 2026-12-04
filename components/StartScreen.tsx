"use client";

import { useState } from "react";
import { signInWithGoogle, startAsGuest } from "@/hooks/useAppStore";
import { supabaseConfigured } from "@/lib/supabase/client";
import GoogleLoginButton from "./GoogleLoginButton";
import { Logo } from "./icons";
import { introSub, introTitle, showToast } from "./ui";

/**
 * 온보딩 이후 1회 시작 화면. 워드마크 · 메인/서브 카피 · 두 개의 시작 버튼만 둔다(추가 텍스트·장식 없음).
 */
export default function StartScreen() {
  const [busy, setBusy] = useState(false);

  const google = async () => {
    if (!supabaseConfigured) {
      showToast("지금은 Google 로그인을 시작할 수 없어요. 로그인 없이 시작해 주세요.");
      return;
    }
    setBusy(true);
    const r = await signInWithGoogle();
    if (r === "error") {
      setBusy(false);
      showToast("로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-white px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(clamp(56px,10.5dvh,96px),env(safe-area-inset-top))]">
      <p className="flex justify-center">
        <Logo height={44} />
      </p>

      <main className="flex flex-1 flex-col items-center justify-start pt-[clamp(88px,15dvh,140px)] text-center">
        <h1 className={introTitle}>
          <span className="block">할 일은 많은데</span>
          <span className="block">뭐부터 해야 할지 모르겠다면?</span>
        </h1>
        <p className={`mt-4 ${introSub}`}>
          <span className="block">복잡한 할 일의 갈피를 잡고</span>
          <span className="block">지금 가장 중요한 일부터 시작해 보세요</span>
        </p>
      </main>

      <div className="flex flex-col items-center">
        <GoogleLoginButton size="start" onClick={google} disabled={busy} aria-disabled={!supabaseConfigured || busy} dimmed={!supabaseConfigured || busy} />
        <button
          type="button"
          onClick={startAsGuest}
          disabled={busy}
          className="mt-2 inline-flex min-h-12 items-center justify-center px-4 text-caption-md font-normal text-subtle active:text-ink"
        >
          로그인 없이 시작하기
        </button>
      </div>
    </div>
  );
}
