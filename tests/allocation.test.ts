import { describe, expect, it } from "vitest";
import { fingerprint } from "../lib/fingerprint";
import { allocationSegments } from "../lib/recommend/allocation";
import type { Effort, Task } from "../lib/types";

function rec(efforts: (Effort | null)[]) {
  const tasks = efforts.map((effort, i) => ({ id: `t${i}`, title: `할 일 | ${i}`, projectId: null, dueDate: null, dueTime: null, importance: "medium", effort }) as Task);
  return {
    taskRankings: tasks.map((t, i) => ({ taskId: t.id, rank: i + 1, reason: "" })),
    taskFingerprints: Object.fromEntries(tasks.map((t) => [t.id, fingerprint(t)])),
  };
}

describe("시간 배분 그래프 데이터", () => {
  it("추천이 없는 항목(0개)은 구간이 없다", () => {
    expect(allocationSegments(rec([]))).toEqual([]);
  });
  it("추천 당시 예상 소요 시간에 비례하고, 미정은 1시간으로 본다", () => {
    expect(allocationSegments(rec(["long", "short"])).map((s) => [s.label, s.weight])).toEqual([["1순위", 150], ["2순위", 30]]);
    expect(allocationSegments(rec([null]))[0].weight).toBe(60);
  });
  it("4개는 1~4순위, 4순위는 Gray", () => {
    const s = allocationSegments(rec(["short", "short", "short", "short"]));
    expect(s.map((x) => x.label)).toEqual(["1순위", "2순위", "3순위", "4순위"]);
    expect(s.map((x) => x.tone)).toEqual([0, 1, 2, 3]);
  });
  it("10개는 1~3순위 + 그 외 7개(합산)", () => {
    const s = allocationSegments(rec(Array(10).fill("medium")));
    expect(s.map((x) => x.label)).toEqual(["1순위", "2순위", "3순위", "그 외 7개"]);
    expect(s[3]).toMatchObject({ tone: 3, weight: 630 });
  });
  it("현재 작업 상태를 받지 않아 완료·수정 후에도 같은 결과다", () => {
    const r = rec(["long", "medium"]);
    expect(allocationSegments(r)).toEqual(allocationSegments(structuredClone(r)));
    expect(allocationSegments.length).toBe(1);
  });
});
