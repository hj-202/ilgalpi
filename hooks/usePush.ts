"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { bindThisDevice, checkBound, clearIntent, disableThisDevice, ensurePermission, pushState, readIntent, saveIntent, readPushEnv, registerServiceWorker, type PushUiState } from "@/lib/push/client";
import { createReconciler, type Reconciler } from "@/lib/push/reconcile";

/**
 * '나의 기록'의 알림 토글 상태와 동작.
 * - 상태는 이 기기의 실제 권한·구독·서버 연결로만 정해진다(받을 수 없으면 OFF)
 * - 권한이 이미 허용돼 있으면 클릭 즉시 화면이 바뀌고(낙관적 UI) 서버 반영은 뒤에서 순서대로 처리한다. 실패하면 이전 상태로 되돌리고 알린다
 * - 권한을 처음 묻는 경우에는 사용자가 실제로 허용한 뒤에만 ON으로 바꾼다
 */
export function usePush(loggedIn: boolean) {
  const [state, setState] = useState<PushUiState>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asking = useRef(false);

  const recompute = useCallback((b: boolean | null) => setState(pushState(readPushEnv(loggedIn, b))), [loggedIn]);

  const [rec] = useState<Reconciler>(() =>
    createReconciler({
      initial: false,
      apply: async (want) => (want ? (await bindThisDevice()) === "on" : await disableThisDevice(false)),
      onApplied: (v, settled) => {
        if (settled) clearIntent();
        track(v ? "Notification Enabled" : "Notification Disabled");
      },
      onFailed: (want, back) => {
        clearIntent();
        setState(back ? "on" : "off");
        setError(want ? "알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요." : "알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.");
      },
      onRunning: setBusy,
    }),
  );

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
      rec.sync(ok);
      recompute(ok);
      // 지난번 토글 직후 앱이 종료돼 서버에 반영되지 못했다면, 사용자가 마지막으로 고른 상태로 이어서 맞춘다
      const intent = readIntent();
      if (intent === null) return;
      if (intent === ok) clearIntent();
      else if (!intent || Notification.permission === "granted") {
        setState(intent ? "on" : "off");
        rec.request(intent);
      } else clearIntent();
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn, recompute, rec]);

  const toggle = useCallback(async () => {
    if (asking.current) return; // 권한 창이 떠 있는 동안에는 중복 클릭을 무시한다
    const r = rec;
    setError(null);
    if (state === "on") {
      setState("off"); // 즉시 반영
      saveIntent(false);
      r.request(false);
      return;
    }
    if (state !== "off") return; // 안내가 필요한 상태(미지원·차단·홈 화면 추가 등)에서는 켤 수 없다

    if (Notification.permission !== "granted") {
      // 처음 묻는 경우: 실제 허용을 확인한 뒤에만 ON으로 바꾼다
      asking.current = true;
      setBusy(true);
      const p = await ensurePermission();
      asking.current = false;
      setBusy(false);
      if (p !== "granted") {
        track("Notification Permission Result", { result: p });
        recompute(false);
        if (p === "dismissed") setError("알림 권한을 선택하지 않아 켜지지 않았어요.");
        return;
      }
      track("Notification Permission Result", { result: "granted" });
    }
    setState("on"); // 허용된 상태: 즉시 반영하고 서버·구독은 뒤에서 처리
    saveIntent(true);
    r.request(true);
  }, [state, recompute, rec]);

  return { state, busy, error, toggle, on: state === "on" };
}
