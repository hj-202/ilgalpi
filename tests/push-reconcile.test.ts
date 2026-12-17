import { describe, expect, it } from "vitest";
import { createReconciler } from "@/lib/push/reconcile";

const defer = () => {
  let resolve!: (v: boolean) => void;
  const promise = new Promise<boolean>((r) => (resolve = r));
  return { promise, resolve };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

function make(initial: boolean, apply: (want: boolean) => Promise<boolean>) {
  const log: string[] = [];
  const r = createReconciler({
    initial,
    apply: async (w) => {
      log.push(`apply:${w}`);
      return apply(w);
    },
    onApplied: (v) => log.push(`applied:${v}`),
    onFailed: (w, back) => log.push(`failed:${w}->${back}`),
  });
  return { r, log };
}

describe("알림 토글 반영(reconciler)", () => {
  it("한 번 누르면 한 번만 반영한다", async () => {
    const { r, log } = make(false, async () => true);
    r.request(true);
    await tick();
    expect(log).toEqual(["apply:true", "applied:true"]);
    expect(r.applied).toBe(true);
  });

  it("처리 중에 빠르게 ON/OFF를 반복해도 요청이 겹치지 않고 마지막 상태로 수렴한다", async () => {
    const d = defer();
    let calls = 0;
    const { r, log } = make(false, (w) => (++calls === 1 ? d.promise : Promise.resolve(true)));
    r.request(true); // 처리 시작(대기)
    r.request(false);
    r.request(true);
    r.request(false);
    r.request(true); // 마지막 의도: ON
    expect(log).toEqual(["apply:true"]);
    d.resolve(true);
    await tick();
    await tick();
    expect(log).toEqual(["apply:true", "applied:true"]); // 이미 ON이라 추가 요청 없음
    expect(r.applied).toBe(true);
  });

  it("마지막 의도가 현재와 다르면 이어서 한 번 더 맞춘다", async () => {
    const d = defer();
    let calls = 0;
    const { r, log } = make(false, () => (++calls === 1 ? d.promise : Promise.resolve(true)));
    r.request(true);
    r.request(false); // 마지막 의도: OFF
    d.resolve(true);
    await tick();
    await tick();
    expect(log).toEqual(["apply:true", "applied:true", "apply:false", "applied:false"]);
    expect(r.applied).toBe(false);
  });

  it("실패하면 마지막 성공 상태로 되돌리고 그 사이 쌓인 요청은 버린다", async () => {
    const d = defer();
    const { r, log } = make(false, () => d.promise);
    r.request(true);
    r.request(false);
    r.request(true);
    d.resolve(false);
    await tick();
    expect(log).toEqual(["apply:true", "failed:true->false"]);
    expect(r.applied).toBe(false);
    // 이후 다시 시도할 수 있다
    r.request(true);
    expect(log[log.length - 1]).toBe("apply:true");
  });

  it("예외가 나도 실패로 처리해 복구한다", async () => {
    const { r, log } = make(true, async () => {
      throw new Error("net");
    });
    r.request(false);
    await tick();
    expect(log).toEqual(["apply:false", "failed:false->true"]);
    expect(r.applied).toBe(true);
  });

  it("처리 중이 아닐 때 외부 확인값으로 기준을 맞춘다", async () => {
    const { r, log } = make(false, async () => true);
    r.sync(true);
    r.request(true); // 이미 ON: 할 일 없음
    await tick();
    expect(log).toEqual([]);
  });
});
