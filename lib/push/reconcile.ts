/**
 * 알림 토글의 "원하는 상태"를 서버·기기 상태에 하나씩 순서대로 맞춘다.
 * - 화면은 클릭 즉시 바뀌고(낙관적 UI), 실제 반영은 여기서 직렬로 처리한다
 * - 빠르게 여러 번 눌러도 요청이 겹치지 않고, 마지막에 누른 상태로 수렴한다(중간 상태는 건너뛴다)
 * - 처리에 실패하면 마지막으로 성공한 상태로 되돌리고 실패를 알린다
 */
export interface Reconciler {
  /** 원하는 상태를 바꾼다(이미 처리 중이면 끝난 뒤 이어서 맞춘다) */
  request(want: boolean): void;
  /** 마지막으로 실제 반영에 성공한 상태 */
  readonly applied: boolean;
  /** 지금 처리 중인가 */
  readonly running: boolean;
  /** 외부에서 실제 상태를 확인했을 때(서버 조회 결과 등) 기준값을 맞춘다 */
  sync(value: boolean): void;
}

export function createReconciler(opts: {
  initial: boolean;
  apply: (want: boolean) => Promise<boolean>;
  /** `settled`: 반영 직후 원하는 상태와 같은가(그 사이 더 눌렀다면 false) */
  onApplied: (value: boolean, settled: boolean) => void;
  /** 실패: `revertedTo`는 되돌아간 상태, `want`는 실패한 시도 */
  onFailed: (want: boolean, revertedTo: boolean) => void;
  onRunning?: (running: boolean) => void;
}): Reconciler {
  let applied = opts.initial;
  let desired = opts.initial;
  let running = false;

  const loop = async () => {
    running = true;
    opts.onRunning?.(true);
    while (applied !== desired) {
      const want = desired;
      let ok = false;
      try {
        ok = await opts.apply(want);
      } catch {
        ok = false;
      }
      if (ok) {
        applied = want;
        opts.onApplied(want, applied === desired);
      } else {
        desired = applied; // 실패한 상태 이후에 쌓인 요청은 버리고 마지막 성공 상태로 복구
        opts.onFailed(want, applied);
        break;
      }
    }
    running = false;
    opts.onRunning?.(false);
  };

  return {
    request(want) {
      desired = want;
      if (!running && applied !== desired) void loop();
    },
    get applied() {
      return applied;
    },
    get running() {
      return running;
    },
    sync(value) {
      if (running) return;
      applied = value;
      desired = value;
    },
  };
}
