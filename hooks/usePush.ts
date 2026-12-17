"use client";

import { useCallback, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { checkBound, disableThisDevice, enableThisDevice, pushState, readPushEnv, registerServiceWorker, type PushUiState } from "@/lib/push/client";

/** '나의 기록'의 알림 토글 상태와 동작. 상태는 이 기기의 실제 권한·구독·서버 연결로만 결정된다 */
export function usePush(loggedIn: boolean) {
  const [state, setState] = useState<PushUiState>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recompute = useCallback((b: boolean | null) => setState(pushState(readPushEnv(loggedIn, b))), [loggedIn]);

  // 처음·로그인 상태가 바뀔 때: 실제 구독이 이 계정에 연결돼 있는지 확인한다(권한 요청은 하지 않는다)
  useEffect(() => {
    let cancelled = false;
    const env = readPushEnv(loggedIn, null);
    const base = pushState({ ...env, subscribedAndBound: false });
    if (!loggedIn || base !== "off") {
      queueMicrotask(() => setState(base));
      return;
    }
    void (async () => {
      const reg = await registerServiceWorker();
      const ok = reg ? await checkBound(reg) : false;
      if (cancelled) return;
      recompute(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn, recompute]);

  const toggle = useCallback(async () => {
    if (busy) return;
    setError(null);
    if (state === "on") {
      setBusy(true);
      const ok = await disableThisDevice();
      setBusy(false);
      recompute(false);
      track("Notification Disabled");
      if (!ok) setError("알림은 껐지만 서버에 반영하지 못했어요. 이 기기로는 더 받지 않아요.");
      return;
    }
    if (state !== "off") return; // 안내가 필요한 상태(미지원·차단·홈 화면 추가 등)에서는 켤 수 없다
    setBusy(true);
    const result = await enableThisDevice();
    setBusy(false);
    if (result === "on") {
      recompute(true);
      track("Notification Permission Result", { result: "granted" });
      track("Notification Enabled");
      return;
    }
    recompute(false);
    if (result === "denied") track("Notification Permission Result", { result: "denied" });
    else if (result === "dismissed") track("Notification Permission Result", { result: "dismissed" });
    else track("Notification Permission Result", { result: "unsupported_or_failed" });
    if (result === "failed") setError("알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
    if (result === "dismissed") setError("알림 권한을 선택하지 않아 켜지지 않았어요.");
  }, [busy, state, recompute]);

  return { state, busy, error, toggle, on: state === "on" };
}
