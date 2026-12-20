"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  hasUnsavedChanges,
  retrySync,
  runImport,
  signInWithGoogle,
  signOut,
  type StoreSnapshot,
} from "@/hooks/useAppStore";
import { usePush } from "@/hooks/usePush";
import { PUSH_GUIDE, pushSubText } from "@/lib/push/client";
import { DEFAULT_AVATAR_SIZE, DEFAULT_AVATAR_SRC } from "@/lib/account/avatar";
import { track, trackPage } from "@/lib/analytics";
import { buildPeriod, pastRecords, type RecordMode } from "@/lib/stats";
import { supabaseConfigured } from "@/lib/supabase/client";
import Button from "./Button";
import { requestAddSheet } from "./DaySection";
import FeedbackModal from "./FeedbackModal";
import GoogleLoginButton from "./GoogleLoginButton";
import { PlusIcon } from "./icons";
import LogoutConfirmModal from "./LogoutConfirmModal";
import RecordChart from "./RecordChart";
import RecordListItem from "./RecordListItem";
import { EmptyState } from "./ui";

/** 계정 프로필 원(48px). 사진이 있으면 꽉 채우고, 없거나 불러오지 못하면 기본 아이콘 */
function Avatar({ url }: { url: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const photo = url && failed !== url ? url : null;
  return (
    <span aria-hidden className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-line">
      {photo ? (
        // 외부(Google) 이미지라 최적화 없이 그대로 쓰고, 이미지 서버가 Referer를 막는 경우를 피하려 보내지 않는다
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(photo)}
          className="size-full rounded-full object-cover object-center"
        />
      ) : (
        <Image src={DEFAULT_AVATAR_SRC} width={DEFAULT_AVATAR_SIZE.width} height={DEFAULT_AVATAR_SIZE.height} alt="" unoptimized />
      )}
      {/* 실제 사진일 때만 1px Inside 테두리(Gray 200). 이미지 위에 겹쳐 크기·배치는 그대로 */}
      {photo && <span className="pointer-events-none absolute inset-0 rounded-full border border-gray-200" />}
    </span>
  );
}

/** ON/OFF 스위치(시각 요소). 상태는 부모 버튼(role=switch)이 가진다. OFF 그레이 · ON 브랜드 컬러 */
function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-primary" : "bg-gray-300"}`}
    >
      <span
        className={`absolute left-1 top-1 size-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-transform duration-200 ${on ? "translate-x-5" : ""}`}
      />
    </span>
  );
}

/** 요약 지표 한 칸: 3칸이 같은 너비를 나눠 갖는다(고정 폭 없음) */
export function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center text-center">
      <strong className="text-head-md font-bold text-ink">{value}</strong>
      <span className="pt-0.5 text-caption-sm text-subtle">{label}</span>
    </div>
  );
}

const ROW =
  "flex w-full items-center gap-2 py-5 text-left text-body-lg font-medium text-ink";

/** 나의 기록: 계정 → 요약 지표 → 주·월 그래프 → 지난 기록 → 의견 보내기 → 로그아웃(로그인 때만) */
export default function MyPage({
  store,
  onOpenDate,
  onOpenHistory,
  onGoHome,
}: {
  store: StoreSnapshot;
  onOpenDate: (d: string) => void;
  onOpenHistory: () => void;
  onGoHome: () => void;
}) {
  const { app, today, auth, sync } = store;
  const [period, setPeriod] = useState<{ mode: RecordMode; offset: number }>({
    mode: "week",
    offset: 0,
  });
  const [feedback, setFeedback] = useState(false);
  // 로그아웃 확인 모달: 열 때 저장되지 않은 변경 여부를 함께 기록한다(null=닫힘)
  const [confirmLogout, setConfirmLogout] = useState<{
    unsaved: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    trackPage("records");
  }, []);

  const tasks = app.tasks;
  // 기록이 없는 상태: 등록한 할 일이 하나도 없을 때만. 할 일은 있는데 완료가 없으면 실제 0% 기록으로 보여준다
  const noRecords = tasks.length === 0;
  const p = buildPeriod(tasks, period.mode, today, period.offset, today);
  const past = pastRecords(tasks, today);
  const recent = past.slice(0, 5);
  const user = auth.status === "account" ? auth.user : null;
  // 알림 토글: 이 기기의 실제 권한·구독 상태로만 ON/OFF가 정해진다(받을 수 없으면 OFF로 보인다)
  const push = usePush(Boolean(user));
  // 비로그인·아이폰 일반 브라우저 안내는 서브 문구 자체를 교체해 보여주므로 별도 안내 줄에는 넣지 않는다(두 문구가 동시에 보이지 않게)
  const pushGuide = push.error ?? (push.state === "login-required" || push.state === "ios-install" ? null : PUSH_GUIDE[push.state]) ?? null;
  const pushSub = pushSubText(Boolean(user), push.state);

  const login = async () => {
    setBusy(true);
    const r = await signInWithGoogle();
    if (r !== "started") setBusy(false);
  };
  const logout = async () => {
    setConfirmLogout(null);
    await signOut();
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Figma 구조: [계정 · 요약 지표 · 그래프(또는 빈 카드)] 한 묶음(간격 16) / 지난 기록 / 하단 메뉴 — 묶음 사이만 32 */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4">
          {user ? (
            <section
              aria-label="계정"
              className="flex items-center gap-4 rounded-2xl bg-primary-soft p-4"
            >
              <Avatar url={user.avatarUrl} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <strong className="truncate text-head-xs font-semibold text-ink">
                  {user.name ?? "Google 계정"}
                </strong>
                {user.email && (
                  <small className="truncate text-body-md text-subtle">
                    {user.email}
                  </small>
                )}
              </div>
            </section>
          ) : (
            <section
              aria-label="로그인 안내"
              className="flex flex-col gap-4 rounded-2xl bg-chip p-4"
            >
              <div className="flex flex-col gap-1">
                <strong className="text-body-lg font-semibold text-ink">
                  지금은 이 브라우저에만 저장돼요
                </strong>
                <p className="text-body-md text-subtle">
                  로그인하면 다른 기기에도 동기화돼요
                </p>
              </div>
              <GoogleLoginButton
                size="small"
                onClick={login}
                disabled={!supabaseConfigured || busy}
                dimmed={!supabaseConfigured || busy}
              />
              {!supabaseConfigured && (
                <p role="status" className="text-caption-sm text-subtle">
                  지금은 로그인을 사용할 수 없어요. 비회원으로 계속 사용할 수
                  있어요
                </p>
              )}
            </section>
          )}

          {/* 저장 실패나 기기 기록 가져오기가 필요할 때만 카드 아래에 보인다 */}
          {user && sync.state === "error" && (
            <p
              role="alert"
              className="flex items-center justify-between gap-2 text-caption-md text-danger-ink"
            >
              <span>저장하지 못했어요</span>
              <button
                type="button"
                onClick={retrySync}
                className="-my-2 min-h-[44px] px-1 font-bold underline underline-offset-2"
              >
                다시 시도
              </button>
            </p>
          )}
          {/* 이 기기의 기록 자동 연동이 실패했을 때만 보인다(원본은 이 기기에 그대로 있다) */}
          {user && store.importState === "error" && (
            <p
              role="alert"
              className="flex items-center justify-between gap-2 text-caption-md text-danger-ink"
            >
              <span>이 기기의 기록을 계정에 연동하지 못했어요</span>
              <button
                type="button"
                onClick={() => void runImport()}
                className="-my-2 min-h-[44px] shrink-0 px-1 font-bold underline underline-offset-2"
              >
                다시 시도
              </button>
            </p>
          )}
        </div>

        {noRecords ? (
          <EmptyState
            icon="history"
            title="아직 쌓인 기록이 없어요"
            description="할 일을 완료하면 여기에 기록이 쌓여요"
            action={
              <Button
                variant="secondary"
                size="xsmall"
                iconLeft={<PlusIcon />}
                aria-haspopup="dialog"
                onClick={() => {
                  requestAddSheet();
                  onGoHome();
                }}
              >
                할 일 추가
              </Button>
            }
          />
        ) : (
          <>
            <section
              aria-label="요약 지표"
              className="flex gap-2 rounded-2xl border border-line bg-white p-4"
            >
              <Metric value={`${p.completed}개`} label="완료한 일" />
              <Metric value={`${p.fullDays}일`} label="모두 완료한 날" />
              <Metric
                value={p.averagePct === null ? "–" : `${p.averagePct}%`}
                label="평균 완료율"
              />
            </section>
            <RecordChart
              tasks={tasks}
              recommendations={app.recommendations}
              anchor={today}
              onPeriod={(mode, offset) => setPeriod({ mode, offset })}
            />
          </>
        )}
      </div>

      <section
        aria-labelledby="past-title"
        className={`flex flex-col ${recent.length > 0 ? "gap-4" : "gap-3"}`}
      >
        <div className="flex items-center justify-between">
          <h2 id="past-title" className="text-head-sm font-bold text-ink">
            지난 기록
          </h2>
          {recent.length > 0 && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="-my-3.5 -mr-1 inline-flex min-h-[44px] items-center gap-0.5 pl-3 text-body-md font-medium text-subtle active:text-ink"
            >
              전체보기
              <Image
                src="/icons/icon_chevron_sm.svg"
                width={16}
                height={16}
                alt=""
                aria-hidden
                unoptimized
                className="-scale-x-100"
              />
            </button>
          )}
        </div>
        {recent.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {recent.map((r, i) => (
              <RecordListItem
                key={r.date}
                {...r}
                last={i === recent.length - 1}
                onOpen={onOpenDate}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-line py-8 text-center text-body-md text-subtle">
            아직 지난 기록이 없어요
          </p>
        )}
      </section>

      <div>
        <button
          type="button"
          role="switch"
          aria-checked={push.on}
          aria-busy={push.busy}
          aria-describedby="deadline-alert-desc"
          onClick={() => void push.toggle()}
          className={`${ROW} ${pushGuide ? "" : "border-b border-line"}`}
        >
          <Image src="/icons/icon_bell.svg" width={24} height={24} alt="" aria-hidden unoptimized />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span>알림</span>
            <span id="deadline-alert-desc" className="text-caption-md font-normal text-subtle">
              {pushSub}
            </span>
          </span>
          <SwitchTrack on={push.on} />
        </button>
        {pushGuide && (
          <p role="status" className="-mt-2 border-b border-line pb-4 pl-8 text-caption-md text-subtle">
            {pushGuide}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            track("Feedback Opened");
            setFeedback(true);
          }}
          className={`${ROW} ${user ? "border-b border-line" : ""}`}
        >
          <Image
            src="/icons/icon_chat.svg"
            width={24}
            height={24}
            alt=""
            aria-hidden
            unoptimized
          />
          <span className="flex-1">의견 보내기</span>
          <Image
            src="/icons/icon_chevron_row.svg"
            width={20}
            height={20}
            alt=""
            aria-hidden
            unoptimized
          />
        </button>
        {user && (
          <button
            type="button"
            onClick={() => setConfirmLogout({ unsaved: hasUnsavedChanges() })}
            className={ROW}
          >
            <Image
              src="/icons/icon_signout.svg"
              width={24}
              height={24}
              alt=""
              aria-hidden
              unoptimized
            />
            <span className="flex-1">로그아웃</span>
            <Image
              src="/icons/icon_chevron_row.svg"
              width={20}
              height={20}
              alt=""
              aria-hidden
              unoptimized
            />
          </button>
        )}
      </div>

      {feedback && <FeedbackModal onClose={() => setFeedback(false)} />}
      {confirmLogout && (
        <LogoutConfirmModal
          unsavedChanges={confirmLogout.unsaved}
          onCancel={() => setConfirmLogout(null)}
          onConfirm={() => void logout()}
        />
      )}
    </div>
  );
}
