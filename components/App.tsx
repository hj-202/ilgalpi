"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { RECORDS_VISITED_KEY } from "./ProfileHint";
import { watchInputModality } from "@/lib/inputModality";
import {
  dismissAuthMessage,
  initAuth,
  refreshClock,
  retryAccountLoad,
  retrySync,
  signOut,
  useAppStore,
  type AuthMessage,
} from "@/hooks/useAppStore";
import { canOfferPush, parseOpenTarget, type OpenTarget } from "@/lib/push/client";
import { loadFlag, saveFlag, type LoadNotice } from "@/lib/storage";
import { HomeHeader, PageHeader } from "./AppHeader";
import Button from "./Button";
import HistoryView from "./HistoryView";
import HomeView from "./HomeView";
import ImportModal from "./ImportModal";
import LogoutConfirmModal from "./LogoutConfirmModal";
import MyPage from "./MyPage";
import Onboarding from "./Onboarding";
import StartScreen from "./StartScreen";
import { ToastHost } from "./ui";

const NOTICE_TEXT: Record<Exclude<LoadNotice, null>, string> = {
  corrupt: "저장된 데이터를 읽지 못해 새로 시작했어요. 이전 데이터는 브라우저에 그대로 남아 있어요.",
  unavailable: "이 브라우저에서는 데이터를 저장할 수 없어요. 새로고침하면 내용이 사라져요.",
  "migrated-effort":
    "예상 소요시간이 새 기준(1시간 이내 / 1~2시간 / 2시간 초과)으로 바뀌었어요. 기존 분 단위 값은 가까운 옵션으로 옮기고 원래 값은 보관돼요.",
  migrated: "이전 버전의 할 일과 완료 기록을 새 버전으로 옮겼어요. 원본은 그대로 보관돼요.",
  "migrated-estimated":
    "이전 버전의 할 일을 새 버전으로 옮겼어요. 일부 완료 기록은 날짜 정보가 없어 오늘로 배치했어요(추정값). 원본은 그대로 보관돼요.",
};

const AUTH_TEXT: Record<Exclude<AuthMessage, null>, string> = {
  cancelled: "로그인을 취소했어요. 비회원으로 계속 사용할 수 있어요.",
  error: "로그인하지 못했어요. 잠시 후 다시 시도해 주세요. 비회원으로는 계속 사용할 수 있어요.",
  expired: "로그인이 만료되어 로그아웃됐어요. 다시 로그인해 주세요. 저장하지 못한 변경이 있었다면 반영되지 않았을 수 있어요.",
  unconfigured: "로그인 설정이 연결되지 않아 시작할 수 없어요.",
};

function Skeleton() {
  return (
    <div className="mx-auto min-h-dvh max-w-[480px] animate-pulse bg-white px-5 py-6" aria-busy="true" aria-label="불러오는 중">
      <div className="h-7 w-24 rounded bg-chip" />
      <div className="mt-6 h-28 rounded-[19px] bg-chip" />
      <div className="mt-6 h-40 rounded-xl bg-chip" />
    </div>
  );
}

function Banner({ children, onClose, tone = "plain", action }: { children: React.ReactNode; onClose?: () => void; tone?: "plain" | "error"; action?: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`mb-3 flex items-start justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-caption-sm ${tone === "error" ? "border-danger-line text-danger-ink" : "border-line text-secondary"}`}
    >
      <p>{children}</p>
      <div className="-my-1 flex shrink-0 items-center">
        {action}
        {onClose && (
          <button type="button" onClick={onClose} className="min-h-[36px] px-2 text-ink">
            닫기
          </button>
        )}
      </div>
    </div>
  );
}

type View = "home" | "records" | "history";

/** 알림을 눌러 들어왔지만 아직 이동하지 못한 목적지(로그인 이후 이어서 이동하려고 탭 세션에만 잠시 보관) */
const PENDING_OPEN_KEY = "ilgalpi:pending-open";
/** 최초 알림 안내(한 번만, 강제하지 않음) */
const PUSH_INTRO_FLAG = "push-intro";

export default function App() {
  const store = useAppStore();
  const [view, setView] = useState<View>("home");
  const [selectedState, setSelected] = useState<string | null>(null);
  const [listToken, setListToken] = useState(0); // 홈 아이콘으로 올 때마다 +1: 홈이 오늘의 할 일 목록으로 되돌아간다
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [openTarget, setOpenTarget] = useState<OpenTarget | null>(null);
  const [pushIntro, setPushIntro] = useState(false);

  useEffect(() => watchInputModality(), []);

  // 알림 클릭으로 들어온 주소(?d=&t=&n=)를 읽고 주소창에서는 지운다. 이전에 보관한 목적지(로그인 후 복귀)도 이어받는다
  useEffect(() => {
    const target = parseOpenTarget(window.location.search);
    if (target) {
      const url = new URL(window.location.href);
      ["d", "t", "n"].forEach((k) => url.searchParams.delete(k));
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      queueMicrotask(() => setOpenTarget(target));
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(PENDING_OPEN_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as OpenTarget;
        queueMicrotask(() => setOpenTarget(saved));
      }
    } catch {
      /* 무시 */
    }
  }, []);
  // 이미 열려 있는 창에서 알림을 누른 경우(Service Worker가 메시지로 알려준다)
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type !== "ilgalpi:push-open") return;
      try {
        const t = parseOpenTarget(new URL(String((e.data as { url: string }).url)).search);
        if (t) setOpenTarget(t);
      } catch {
        /* 무시 */
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  // 나의 기록에 한 번이라도 들어오면 프로필 안내는 더 보이지 않는다(사용자 기록과 분리된 별도 플래그)
  useEffect(() => {
    if (view === "records") saveFlag(RECORDS_VISITED_KEY, "1");
  }, [view]);

  // 세션 복원·탭 복귀·자정 경과 때 오늘 날짜를 다시 계산한다(AI는 자동 호출하지 않는다)
  useEffect(() => {
    initAuth();
    const onVisible = () => document.visibilityState === "visible" && refreshClock();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshClock);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        refreshClock();
        schedule();
      }, next.getTime() - now.getTime());
    };
    schedule();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshClock);
      clearTimeout(timer);
    };
  }, []);

  // 홈은 화면을 벗어나도 마운트된 채(숨김) 유지한다: 할 일/추천 결과 화면, 캘린더 상태, 선택 날짜, 저장된 추천 결과,
  // 작업 가능 시간·추가 상황 입력이 그대로 남고 추천 API도 다시 호출되지 않는다. 스크롤 위치는 따로 기억한다.
  const homeScroll = useRef(0);
  const restoreScroll = useRef(false);
  // 날짜 상세에서 브라우저 뒤로가기를 눌렀을 때 돌아갈 곳(history=전체보기, records=나의 기록)
  const detailFrom = useRef<"history" | "records" | null>(null);

  // 지난 기록 전체보기·날짜 상세는 브라우저 뒤로가기와 함께 동작한다
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const kind = (e.state as { ilgalpi?: string } | null)?.ilgalpi;
      const from = detailFrom.current;
      detailFrom.current = null;
      setView((v) => {
        if (v === "home" && from) return from; // 날짜 상세 → 직전 화면
        return kind === "history" ? "history" : v === "history" ? "records" : v;
      });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (view === "home" && restoreScroll.current) window.scrollTo(0, homeScroll.current);
    else window.scrollTo(0, 0);
    restoreScroll.current = false;
  }, [view]);

  /** 홈 화면에서 다른 화면으로 나갈 때 스크롤 위치를 기억한다 */
  const leaveHome = (next: View) => {
    homeScroll.current = window.scrollY;
    setView(next);
  };
  const openHistory = useCallback(() => {
    window.history.pushState({ ilgalpi: "history" }, "");
    setView("history");
  }, []);
  const leaveHistory = useCallback(() => {
    if ((window.history.state as { ilgalpi?: string } | null)?.ilgalpi === "history") window.history.back();
    else setView("records");
  }, []);
  const openDate = useCallback(
    (ymd: string) => {
      track("History Detail Viewed");
      const from = view === "history" ? "history" : "records";
      detailFrom.current = from;
      window.history.pushState({ ilgalpi: "detail" }, "");
      setSelected(ymd);
      setView("home");
    },
    [view],
  );

  /** 나의 기록 뒤로가기: 들어오기 직전의 홈(화면·날짜·스크롤)으로 돌아간다 */
  const backToHome = () => {
    detailFrom.current = null;
    restoreScroll.current = true;
    setView("home");
  };
  /**
   * 기록 화면의 홈 아이콘: 선택 날짜·추천 결과 화면과 상관없이 '오늘의 할 일 목록'으로 간다.
   * 홈은 마운트된 채라 추천 API는 호출되지 않고 저장된 추천·입력값도 그대로다(보던 화면만 오늘 목록으로 되돌린다).
   */
  const goToday = () => {
    detailFrom.current = null;
    restoreScroll.current = false;
    setSelected(null);
    setListToken((n) => n + 1);
    setView("home");
  };
  /** 헤더 로고: 홈 맨 위로 */
  const goHome = () => {
    window.scrollTo(0, 0);
  };

  const authStatus = store?.auth.status;
  const accountLoadState = store?.accountLoad;
  // 목적지 적용: 로그인 확인·계정 데이터 로드가 끝난 뒤 해당 날짜의 홈으로 가고, 있으면 할 일로 스크롤·강조한다(AI 추천은 호출하지 않는다)
  useEffect(() => {
    if (!openTarget || !store || authStatus === "checking" || accountLoadState === "loading") return;
    if (authStatus === "guest") {
      // 로그인이 필요하다: 로그인 뒤 원래 목적지로 오도록 탭 세션에만 보관한다
      try {
        window.sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify(openTarget));
      } catch {
        /* 무시 */
      }
      queueMicrotask(() => setOpenTarget(null));
      return;
    }
    try {
      window.sessionStorage.removeItem(PENDING_OPEN_KEY);
    } catch {
      /* 무시 */
    }
    track("Notification Opened", { notification_type: openTarget.type });
    detailFrom.current = null;
    restoreScroll.current = false;
    const { date, taskId: id } = openTarget;
    queueMicrotask(() => {
      setSelected(date);
      setListToken((n) => n + 1); // 추천 결과 화면에 있었다면 목록으로(저장된 추천·입력값은 그대로, API 호출 없음)
      setView("home");
      setOpenTarget(null);
    });
    if (!id) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      const el = document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`);
      if (el) {
        clearInterval(timer);
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        el.style.transition = "background-color 300ms";
        el.style.backgroundColor = "var(--color-primary-soft)";
        setTimeout(() => (el.style.backgroundColor = ""), 2400);
      } else if (tries >= 10) clearInterval(timer); // 삭제됐거나 없으면 날짜 홈에 머문다
    }, 200);
  }, [openTarget, store, authStatus, accountLoadState]);

  // 최초 알림 안내: 로그인한 기기가 알림을 켤 수 있고 아직 안내한 적이 없을 때 한 번만(권한은 요청하지 않는다)
  useEffect(() => {
    if (authStatus === "account" && accountLoadState === "idle" && !loadFlag(PUSH_INTRO_FLAG) && canOfferPush()) queueMicrotask(() => setPushIntro(true));
  }, [authStatus, accountLoadState]);

  if (!store) return <Skeleton />;
  const { app, today, notice, onboarded, started, auth, accountLoad, sync, authMessage } = store;

  // 세션 확인·계정 데이터 로드가 끝나기 전에는 비회원/로그인 UI를 확정해 보여주지 않는다
  if (auth.status === "checking" || (auth.status === "account" && accountLoad === "loading")) return <Skeleton />;
  if (auth.status === "account" && accountLoad === "error") {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col items-center justify-center gap-4 bg-white px-8 text-center">
        <p role="alert" className="text-body-lg">
          계정 데이터를 불러오지 못했어요. 네트워크 연결을 확인하고 다시 시도해 주세요.
        </p>
        <div className="flex gap-2">
          <Button onClick={retryAccountLoad}>다시 시도</Button>
          <Button variant="tertiary" onClick={() => setConfirmLogout(true)}>
            로그아웃
          </Button>
        </div>
        {confirmLogout && (
          <LogoutConfirmModal
            onCancel={() => setConfirmLogout(false)}
            onConfirm={() => {
              setConfirmLogout(false);
              void signOut();
            }}
          />
        )}
      </div>
    );
  }
  if (!onboarded) return <Onboarding />;
  if (!started && auth.status === "guest") return (<><StartScreen /><ToastHost /></>);

  const selected = selectedState ?? today;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-white shadow-[0_0_0_1px_var(--color-line)]">
      {/* 모든 화면이 같은 헤더 규격(높이 64 · 좌우 20)을 쓴다. 본문은 헤더 아래 16px부터 시작한다 */}
      {view === "home" && (
        <HomeHeader
          onHome={goHome}
          onProfile={() => {
            if (document.querySelector("[data-profile-hint]")) track("Profile Hint Clicked");
            leaveHome("records");
          }}
          today={today}
        />
      )}
      {view === "records" && <PageHeader title="나의 기록" backLabel="홈으로 돌아가기" onBack={backToHome} onHome={goToday} />}
      {view === "history" && <PageHeader title="지난 기록" backLabel="나의 기록으로 돌아가기" onBack={leaveHistory} onHome={goToday} />}
      <main className={`flex-1 px-5 pt-4 ${view === "home" ? "pb-[calc(112px+env(safe-area-inset-bottom))]" : "pb-[calc(40px+env(safe-area-inset-bottom))]"}`}>

        {pushIntro && view === "home" && (
          <Banner
            onClose={() => {
              saveFlag(PUSH_INTRO_FLAG);
              setPushIntro(false);
            }}
            action={
              <button
                type="button"
                onClick={() => {
                  saveFlag(PUSH_INTRO_FLAG);
                  setPushIntro(false);
                  leaveHome("records");
                }}
                className="min-h-[36px] px-2 font-bold underline underline-offset-2"
              >
                알림 설정
              </button>
            }
          >
            마감이 다가오면 알려드릴 수 있어요. 나의 기록에서 알림을 켤 수 있어요.
          </Banner>
        )}
        {notice && !dismissedNotice && <Banner onClose={() => setDismissedNotice(true)}>{NOTICE_TEXT[notice]}</Banner>}
        {authMessage && (
          <Banner tone={authMessage === "cancelled" ? "plain" : "error"} onClose={dismissAuthMessage}>
            {AUTH_TEXT[authMessage]}
          </Banner>
        )}
        {auth.status === "account" && sync.state === "error" && (
          <Banner
            tone="error"
            action={
              <button type="button" onClick={retrySync} className="min-h-[36px] px-2 font-bold underline underline-offset-2">
                다시 시도
              </button>
            }
          >
            변경 사항을 저장하지 못했어요. 이 기기에는 보이지만 계정에는 아직 저장되지 않았어요.
          </Banner>
        )}

        <div hidden={view !== "home"}>
          <HomeView app={app} today={today} selected={selected} onSelect={setSelected} active={view === "home"} listToken={listToken} />
        </div>
        {view === "records" && <MyPage store={store} onOpenDate={openDate} onOpenHistory={openHistory} onGoHome={() => setView("home")} />}
        {view === "history" && <HistoryView tasks={app.tasks} today={today} onOpenDate={openDate} />}
      </main>

      {store.importOffer && <ImportModal offer={store.importOffer} state={store.importState} />}
      <ToastHost />
    </div>
  );
}
