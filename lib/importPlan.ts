import type { AppState, Project, Task } from "./types";

/*
 * 이 기기의 비회원 기록을 계정으로 가져오는 계획(순수 함수 — 저장소·네트워크 없음).
 *
 * 계정별 가져오기 결정은 localStorage `ilgalpi:import:<uid>`에 저장한다.
 *  - "declined": 가져오지 않기를 선택함 → 이후에도 자동·재요청 없음(선택 유지)
 *  - "done"(이전 버전): 가져왔다는 사실만 있고 어떤 기록을 가져왔는지는 알 수 없음("legacy")
 *  - JSON {v:2,…}(현재 버전): 이미 처리한 할 일·프로젝트 ID 목록("ledger")
 *
 * 재로그인 때는 ledger에 없고 서버에도 없는 기록(= 로그아웃 상태에서 새로 만든 기록)만 올린다.
 * 서버에서 삭제한 기록이 비회원 사본 때문에 되살아나지 않도록, 이미 처리한 ID는 다시 올리지 않는다.
 * legacy는 새 기록과 '가져온 뒤 서버에서 삭제된 기록'을 구분할 수 없으므로(생성 시각 추정 금지) 사용자 확인을 거친다.
 */

export interface ImportLedger {
  v: 2;
  /** 마지막으로 처리한 시각(ISO) — 안내·진단용, 판단에는 쓰지 않는다 */
  at: string;
  tasks: string[];
  projects: string[];
}

export type FlagState = { kind: "none" } | { kind: "declined" } | { kind: "legacy" } | { kind: "ledger"; ledger: ImportLedger };

export function parseImportFlag(raw: string | null): FlagState {
  if (raw === null) return { kind: "none" };
  if (raw === "declined") return { kind: "declined" };
  if (raw.startsWith("{")) {
    try {
      const v = JSON.parse(raw) as Partial<ImportLedger>;
      if (v && v.v === 2 && Array.isArray(v.tasks) && Array.isArray(v.projects)) {
        const ids = (a: unknown[]) => a.filter((x): x is string => typeof x === "string");
        return { kind: "ledger", ledger: { v: 2, at: typeof v.at === "string" ? v.at : "", tasks: ids(v.tasks), projects: ids(v.projects) } };
      }
    } catch {
      // 읽을 수 없는 값은 이력이 불명확한 것으로 보고 사용자 확인을 거친다
    }
  }
  return { kind: "legacy" }; // "done" 및 알 수 없는 값
}

export function serializeLedger(l: ImportLedger): string {
  return JSON.stringify(l);
}

/** 지금까지 처리한 ID에 이 기기의 모든 비회원 기록 ID를 더한 새 이력(가져왔거나, 서버에 이미 있거나, 사용자가 건너뛴 기록) */
export function nextLedger(prev: ImportLedger | null, guest: AppState, now: Date): ImportLedger {
  return {
    v: 2,
    at: now.toISOString(),
    tasks: [...new Set([...(prev?.tasks ?? []), ...guest.tasks.map((t) => t.id)])],
    projects: [...new Set([...(prev?.projects ?? []), ...guest.projects.map((p) => p.id)])],
  };
}

export interface NewRecordsPlan {
  /** importLocal에 넘길 부분 상태(후보 할 일·필요한 프로젝트·해당 날짜의 가용 시간·추천) */
  local: AppState;
  tasks: number;
  projects: number;
  from: string | null;
  to: string | null;
}

/**
 * 가져올 새 기록. 이미 서버에 있는 기록은 덮어쓰지 않는다(서버 최신 데이터 보호).
 * handled가 null(legacy)이면 '서버에 없는 모든 비회원 기록'이 후보이며 사용자 확인이 필요하다.
 */
export function planNewRecords(guest: AppState, server: AppState, handled: ImportLedger | null): NewRecordsPlan | null {
  const serverT = new Set(server.tasks.map((t) => t.id));
  const serverP = new Set(server.projects.map((p) => p.id));
  const doneT = new Set(handled?.tasks ?? []);
  const doneP = new Set(handled?.projects ?? []);

  const tasks: Task[] = guest.tasks.filter((t) => !serverT.has(t.id) && !doneT.has(t.id));
  const used = new Set(tasks.map((t) => t.projectId).filter((x): x is string => !!x));
  // 새 할 일이 참조하는 프로젝트는 서버에 없으면 함께 올린다(참조 무결성). 그 밖에는 처리하지 않은 새 프로젝트만 올린다
  const projects: Project[] = guest.projects.filter((p) => !serverP.has(p.id) && (!doneP.has(p.id) || used.has(p.id)));
  if (tasks.length === 0 && projects.length === 0) return null;

  const dates = [...new Set(tasks.map((t) => t.plannedDate))];
  const local: AppState = {
    ...guest,
    tasks,
    projects,
    dailyAvailableMinutes: Object.fromEntries(dates.filter((d) => d in guest.dailyAvailableMinutes).map((d) => [d, guest.dailyAvailableMinutes[d]])),
    recommendations: Object.fromEntries(dates.filter((d) => d in guest.recommendations).map((d) => [d, guest.recommendations[d]])),
  };
  const sorted = tasks.map((t) => t.plannedDate).sort();
  return { local, tasks: tasks.length, projects: projects.length, from: sorted[0] ?? null, to: sorted.at(-1) ?? null };
}

export type ImportDecision =
  | { action: "skip" } // 할 일 없음·거절한 계정 등
  | { action: "first-auto" } // 이 기기에서 처음 로그인하는 계정: 전체를 자동 연동
  | { action: "first-ask" } // 처음이지만 다른 계정이 이미 처리한 기기: 사용자에게 먼저 묻는다
  | { action: "record-only" } // 새 기록이 없어 이력만 기록
  | { action: "auto-new"; plan: NewRecordsPlan }
  | { action: "ask-new"; plan: NewRecordsPlan };

/**
 * 로그인 직후 동작 결정.
 * - 새 기록 자동 연동은 이 기기에서 다른 계정이 처리한 흔적이 없고 이 계정 이력(ledger)이 있을 때만 한다.
 * - 이력이 불명확(legacy)하거나 공용 기기이면 항상 사용자 확인을 거친다.
 */
export function decideImport(input: { flag: FlagState; guest: AppState; server: AppState | null; otherAccountHandled: boolean }): ImportDecision {
  const { flag, guest, server, otherAccountHandled } = input;
  if (flag.kind === "declined" || guest.tasks.length === 0) return { action: "skip" };
  if (flag.kind === "none") return { action: otherAccountHandled ? "first-ask" : "first-auto" };
  if (!server) return { action: "skip" };
  const plan = planNewRecords(guest, server, flag.kind === "ledger" ? flag.ledger : null);
  if (!plan) return { action: "record-only" };
  if (flag.kind === "ledger" && !otherAccountHandled) return { action: "auto-new", plan };
  return { action: "ask-new", plan };
}
