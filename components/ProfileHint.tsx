"use client";

import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { type HintContext, PROFILE_HINT_POLICY, sessionActive, shouldShowProfileHint } from "@/lib/hintPolicy";
import { loadFlagValue, saveFlag } from "@/lib/storage";
import Bubble from "./Bubble";

/** 별도 기록(사용자 데이터와 분리): 나의 일갈피 방문 여부, 마지막 노출 날짜 */
export const RECORDS_VISITED_KEY = "hint:records-visited";
const SHOWN_DATE_KEY = "hint:profile-shown";
const SESSION_KEY = "ilgalpi:hint:profile-session";

/** 이 탭의 접속 세션 기록(sessionStorage). 쓸 수 없는 환경에서는 메모리에만 두어 새로고침 전까지라도 반복 노출을 막는다 */
let memSession: HintContext["session"] = null;
function readSession(): HintContext["session"] {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) ?? "null") as HintContext["session"];
    if (v && typeof v.shownAt === "number" && typeof v.seenAt === "number") return v;
    return null;
  } catch {
    return memSession;
  }
}
function writeSession(v: NonNullable<HintContext["session"]>) {
  memSession = v;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(v));
  } catch {
    /* 메모리 기록으로 대신한다 */
  }
}

export const HINT_DELAY_MS = 500; // 홈 진입 후 나타나기까지
export const HINT_FADE_MS = 300;
export const HINT_SHOW_MS = 5000; // 완전히 나타난 뒤 유지 시간

/**
 * 모달·시트(role=dialog)가 떠 있으면 보여주지 않는다. 하단 추천 안내 말풍선은 화면 아래쪽, 이 안내는 헤더 아래라 서로 겹치지 않아 함께 보일 수 있다
 * (할 일이 없는 신규 사용자는 추천 안내가 늘 떠 있으므로 이것까지 막으면 가장 필요한 사용자에게 보이지 않는다).
 */
const OTHER_OVERLAY = '[role="dialog"], [aria-modal="true"]';
const overlayOpen = () => !!document.querySelector(OTHER_OVERLAY);

type Phase = "hidden" | "pre" | "in" | "out"; // pre: 투명 상태로 먼저 그려 Fade-in 전환을 만든다

/**
 * 프로필 아이콘 바로 아래의 일회성 기능 안내(헤더 안에서 아이콘 아래, 꼬리는 위쪽).
 * 홈 진입 0.5초 뒤 Fade-in → 5초 유지 → 0.3초 Fade-out. 노출 정책은 `lib/hintPolicy.ts`(현재: 새로운 접속 세션당 1회)가 정한다.
 * 화면은 어둡게 하지 않고 터치도 가로채지 않는다. 홈을 벗어나면(프로필 클릭 포함) 이 컴포넌트가 사라지며 즉시 숨는다.
 */
export default function ProfileHint({ today }: { today: string }) {
  const [phase, setPhase] = useState<Phase>("hidden");

  useEffect(() => {
    const policy = PROFILE_HINT_POLICY;
    const now = Date.now();
    const session = readSession();
    const ctx: HintContext = { now, today, visited: loadFlagValue(RECORDS_VISITED_KEY) !== null, shownDate: loadFlagValue(SHOWN_DATE_KEY), session };
    if (!shouldShowProfileHint(policy, ctx)) {
      // 같은 접속 세션: 홈을 본 시각만 갱신한다(오래 쉬었다가 돌아오면 새 세션으로 본다)
      if (policy.mode === "session" && session && sessionActive(session, now, policy.idleMs)) writeSession({ ...session, seenAt: now });
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    let watch: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      timers.forEach(clearTimeout);
      if (watch) clearInterval(watch);
      setPhase("hidden");
    };
    timers.push(
      setTimeout(() => {
        // 이 사이에 모달이 떴거나 탭이 가려졌다면 오늘 몫을 쓰지 않고 넘어간다
        if (overlayOpen() || document.visibilityState !== "visible") return;
        saveFlag(SHOWN_DATE_KEY, today);
        writeSession({ shownAt: Date.now(), seenAt: Date.now() });
        track("Profile Hint Shown");
        setPhase("pre");
        requestAnimationFrame(() => requestAnimationFrame(() => setPhase((p) => (p === "pre" ? "in" : p))));
        // 노출 중 모달·시트가 나타나면 바로 숨긴다
        watch = setInterval(() => {
          if (overlayOpen()) stop();
        }, 200);
        timers.push(
          setTimeout(() => {
            setPhase("out");
            timers.push(setTimeout(stop, HINT_FADE_MS));
          }, HINT_FADE_MS + HINT_SHOW_MS),
        );
      }, HINT_DELAY_MS),
    );
    return () => {
      timers.forEach(clearTimeout);
      if (watch) clearInterval(watch);
    };
  }, [today]);

  if (phase === "hidden") return null;
  return (
    <div
      id="profile-hint"
      role="tooltip"
      data-profile-hint
      className="pointer-events-none absolute right-3 top-[calc(100%-14px)] w-max select-none whitespace-nowrap transition-opacity ease-out"
      style={{ opacity: phase === "in" ? 1 : 0, transitionDuration: `${HINT_FADE_MS}ms` }}
    >
      {/* 아이콘 중심은 헤더 오른쪽 끝에서 32px, 말풍선 오른쪽 끝은 12px → 꼬리는 오른쪽 끝에서 20px */}
      <Bubble tail="up" tailFromRight={20}>
        나의 기록을 확인해 보세요
      </Bubble>
    </div>
  );
}
