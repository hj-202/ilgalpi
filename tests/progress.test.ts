import { describe, expect, it } from "vitest";
import { detectQaSession, isPreviewDeploy, QA_SESSION_KEY, shouldCollectAnalytics } from "../lib/env";
import { dayWhen, progressCopy, progressTier } from "../lib/progress";

describe("달성률 구간", () => {
  it.each([
    [0, 4, "start"],
    [1, 4, "early"],
    [49, 100, "early"],
    [2, 4, "middle"],
    [74, 100, "middle"],
    [3, 4, "near"],
    [199, 200, "near"],
    [4, 4, "done"],
  ] as const)("%i/%i → %s", (done, total, tier) => expect(progressTier(done, total)).toBe(tier));

  it("오늘은 시안 문구를 쓴다", () => {
    expect(progressCopy(1, 4, "today")).toEqual(["좋은 시작이에요!", "이 흐름 그대로 다음으로 이어가요"]);
  });

  it("오늘이 아닌 날짜의 문구에는 '오늘'이 없다", () => {
    for (const when of ["past", "future"] as const)
      for (const done of [0, 1, 2, 3, 4]) expect(progressCopy(done, 4, when).join(" ")).not.toContain("오늘");
  });

  it("날짜 구분", () => {
    expect([dayWhen("2026-12-04", "2026-12-04"), dayWhen("2026-12-05", "2026-12-04"), dayWhen("2026-11-30", "2026-12-04")]).toEqual(["today", "future", "past"]);
  });
});

describe("Preview 데이터 분리", () => {
  it("빌드 환경이 preview면 도메인과 무관하게 Preview", () => expect(isPreviewDeploy("preview", "ilgalpi.vercel.app")).toBe(true));
  it("production 빌드는 어떤 도메인이든 운영", () => expect(isPreviewDeploy("production", "ilgalpi-abc.vercel.app")).toBe(false));
  it("환경 값이 없으면 운영 도메인이 아닌 vercel.app만 Preview", () => {
    expect(isPreviewDeploy("", "ilgalpi-git-feat-x.vercel.app")).toBe(true);
    expect(isPreviewDeploy("", "ilgalpi.vercel.app")).toBe(false);
    expect(isPreviewDeploy(undefined, "localhost")).toBe(false);
  });
});

describe("분석 수집 판별", () => {
  it("운영 빌드 또는 운영 도메인(환경 값 없음)에서만 수집", () => {
    expect(shouldCollectAnalytics("production", "anything.example")).toBe(true);
    expect(shouldCollectAnalytics("", "ilgalpi.vercel.app")).toBe(true);
    expect(shouldCollectAnalytics(undefined, "ilgalpi.vercel.app")).toBe(true);
  });
  it("localhost·Preview·알 수 없는 환경은 수집하지 않는다", () => {
    expect(shouldCollectAnalytics("", "localhost")).toBe(false);
    expect(shouldCollectAnalytics(undefined, undefined)).toBe(false);
    expect(shouldCollectAnalytics("preview", "ilgalpi.vercel.app")).toBe(false);
    expect(shouldCollectAnalytics("development", "ilgalpi.vercel.app")).toBe(false);
    expect(shouldCollectAnalytics("", "ilgalpi-git-x.vercel.app")).toBe(false);
  });
});

describe("QA 세션(?qa=1)은 분석 수집을 막는다", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it("qa=1이면 true이고 세션에 표시를 남긴다", () => {
    const st = mem();
    expect(detectQaSession("?qa=1", st)).toBe(true);
    expect(st.getItem(QA_SESSION_KEY)).toBe("1");
  });
  it("표시가 남은 뒤에는 URL에 qa가 없어도(이동·새로고침) 유지된다", () => {
    const st = mem();
    detectQaSession("?qa=1", st);
    expect(detectQaSession("", st)).toBe(true);
    expect(detectQaSession("?x=1", st)).toBe(true);
  });
  it("일반 사용자(qa 없음·qa=0 등)는 영향이 없다", () => {
    expect(detectQaSession("", mem())).toBe(false);
    expect(detectQaSession(undefined, mem())).toBe(false);
    expect(detectQaSession("?qa=0", mem())).toBe(false);
    expect(detectQaSession("?qa=true", mem())).toBe(false);
    expect(detectQaSession("?utm=1", undefined)).toBe(false);
  });
  it("sessionStorage가 막혀 있어도 오류 없이 현재 URL만 본다", () => {
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(detectQaSession("?qa=1", broken)).toBe(true);
    expect(detectQaSession("", broken)).toBe(false);
  });
});
