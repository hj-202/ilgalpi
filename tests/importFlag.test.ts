import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importHandledByOtherAccount, saveFlag } from "@/lib/storage";

function stubStorage() {
  const m = new Map<string, string>();
  const ls = {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
  vi.stubGlobal("window", { localStorage: ls });
}

describe("기기 기록 자동 연동: 다른 계정과 섞이지 않는 조건", () => {
  beforeEach(stubStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("이 기기에서 처음 로그인하는 계정은 자동 연동 대상(다른 계정 기록 없음)", () => {
    expect(importHandledByOtherAccount("A")).toBe(false);
  });
  it("같은 계정의 기존 결정은 '다른 계정'으로 보지 않는다", () => {
    saveFlag("import:A", "done");
    expect(importHandledByOtherAccount("A")).toBe(false);
  });
  it("다른 계정이 이미 가져왔거나 거절했다면 자동 연동하지 않고 사용자에게 묻는다", () => {
    saveFlag("import:A", "done");
    expect(importHandledByOtherAccount("B")).toBe(true);
    saveFlag("import:C", "declined");
    expect(importHandledByOtherAccount("D")).toBe(true);
  });
  it("관련 없는 플래그는 영향을 주지 않는다", () => {
    saveFlag("started");
    expect(importHandledByOtherAccount("A")).toBe(false);
  });
});
