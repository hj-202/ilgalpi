"use client";

import { useEffect, useState } from "react";

/*
 * 푸시 QA 전용 화면. QA 환경(PUSH_QA_MODE=1)이고 허용된 테스트 계정으로 로그인했을 때만 보인다.
 * 그 외(운영 포함)에는 서버가 404를 돌려주므로 아무것도 그리지 않는다. 일반 화면 어디에서도 링크하지 않는다.
 */
const KINDS = [
  ["due1h", "마감 1시간 전"],
  ["date18", "날짜 지정 18시"],
  ["date23", "날짜 지정 23시"],
  ["nodue23", "기한 없음 23시"],
  ["merged23", "23시 통합"],
] as const;

/** 이 기기의 오늘 날짜(YYYY-MM-DD) */
function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function call(body: unknown) {
  const r = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.status === 404 ? { ok: false, code: "NOT_FOUND" } : r.json();
}

export default function QaPush() {
  const [info, setInfo] = useState<{ devices: number; configured: boolean } | null | "none">(null);
  const [out, setOut] = useState("");
  const [now, setNow] = useState("");
  const [delay, setDelay] = useState(false);

  useEffect(() => {
    void fetch("/api/push/test").then(async (r) => setInfo(r.ok ? await r.json() : "none"));
  }, []);

  if (info === null || info === "none") return null;
  const run = async (label: string, body: unknown) => setOut(`${label}: ${JSON.stringify(await call(body))}`);
  const btn = "rounded-lg border border-line px-3 py-2 text-body-md";
  return (
    <main className="mx-auto flex max-w-[480px] flex-col gap-4 p-5">
      <h1 className="text-head-sm font-bold">푸시 QA</h1>
      <p className="text-body-md text-subtle">등록된 이 계정의 기기 {info.devices}대 · 서버 설정 {info.configured ? "완료" : "없음"}</p>
      <section className="flex flex-col gap-2">
        <h2 className="text-body-lg font-semibold">즉시 테스트 발송(내 기기로만)</h2>
        <label className="flex items-center gap-2 text-body-md">
          <input type="checkbox" checked={delay} onChange={(e) => setDelay(e.target.checked)} /> 10초 뒤에 보내기(앱을 닫거나 화면을 잠글 시간)
        </label>
        <p className="text-caption-md text-subtle">알림을 누르면 오늘 날짜 홈의 &quot;알림 테스트 할 일&quot;로 이동해요(테스트 계정의 QA 데이터에만 생겨요).</p>
        <div className="flex flex-wrap gap-2">
          {KINDS.map(([k, label]) => (
            <button key={k} className={btn} onClick={() => void run(label, { action: "sample", kind: k, date: localDate(), delay: delay ? 10 : 0 })}>
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-body-lg font-semibold">예약 시각 시뮬레이션(내 할 일·내 기기만)</h2>
        <p className="text-caption-md text-subtle">입력한 시각을 &quot;지금&quot;으로 보고 실제 규칙·발송 기록(중복 방지)을 그대로 적용해요.</p>
        <input type="datetime-local" value={now} onChange={(e) => setNow(e.target.value)} className="rounded-lg border border-line p-2" />
        <div className="flex gap-2">
          <button className={btn} disabled={!now} onClick={() => void run("시뮬레이션", { action: "simulate", now: new Date(now).toISOString() })}>
            이 시각으로 실행
          </button>
          <button className={btn} onClick={() => void run("지금 실행", { action: "simulate" })}>
            지금 시각으로 실행
          </button>
          <button className={btn} onClick={() => void run("테스트 할 일 정리", { action: "cleanup" })}>
            테스트 할 일 삭제
          </button>
          <button className={btn} onClick={() => void run("기록 초기화", { action: "reset" })}>
            내 발송 기록 초기화
          </button>
        </div>
      </section>
      {out && <pre className="whitespace-pre-wrap break-all rounded-lg bg-chip p-3 text-caption-md">{out}</pre>}
    </main>
  );
}
