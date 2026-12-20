"use client";

import { useLayoutEffect, useRef } from "react";
import type { ProgressTier } from "@/lib/progress";
import { CLOVER_STAGES } from "./cloverAssets";

/*
 * 달성률 카드의 클로버 캐릭터(Figma 톤앤매너 12/20 clover-stage0~4, 52×52).
 * 모양·컬러는 public/icons/clover/*.svg(Figma 원본 export)와 같고, 점프·파티클 모션을 위해 인라인 SVG로 렌더한다(components/cloverAssets.ts는 원본에서 자동 생성).
 * 0% 잠자는 씨앗 · 1~3단계 한잎/두잎/세잎 · 100% 네잎클로버 + 골드 파티클 3개.
 *
 * 모션(globals.css `.clover-frame`):
 *  - 같은 날짜(motionKey)에서 완료 수가 늘어 단계가 오를 때만 380ms 동안 5px 점프 후 착지
 *  - 100%에 도달할 때만 파티클이 80ms 간격으로 순차 등장하고 이후 유지
 *  - 단계 하락 · 날짜 이동 · 첫 렌더(새로고침/재진입)는 모션 없이 최종 상태로 바로 보인다
 *  - prefers-reduced-motion에서는 CSS가 애니메이션을 끈다
 */

const STAGE: Record<ProgressTier, number> = { start: 0, early: 1, middle: 2, near: 3, done: 4 };
const LABEL = ["잠자는 씨앗", "한 잎 클로버", "두 잎 클로버", "세 잎 클로버", "네 잎 클로버"] as const;

type Props = {
  tier: ProgressTier;
  done: number;
  total: number;
  /** 모션을 켜는 키(보고 있는 날짜). 없으면 정적인 캐릭터다 */
  motionKey?: string;
};

export default function ProgressClover({ tier, done, total, motionKey }: Props) {
  const frame = useRef<SVGSVGElement>(null);
  const last = useRef<{ key?: string; done: number; rank: number } | null>(null);
  const rank = STAGE[tier];
  const stage = CLOVER_STAGES[rank];

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const before = last.current;
    last.current = { key: motionKey, done, rank };
    const stop = () => {
      el.removeAttribute("data-jump");
      el.removeAttribute("data-particles");
    };
    if (!before || before.key !== motionKey) return stop(); // 처음 그려졌거나 다른 날짜
    if (done < before.done || rank < before.rank) return stop(); // 완료 취소·단계 하락: 점프 없이 전환
    if (!motionKey || total <= 0 || done <= before.done || rank <= before.rank) return; // 단계가 오르지 않았으면 진행 중인 모션은 그대로 둔다
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return stop();
    stop(); // 연속으로 체크하면 이전 모션을 끝내고 새로 시작한다
    void el.getBoundingClientRect(); // 같은 속성을 다시 붙여도 애니메이션이 재시작되도록 스타일을 확정한다
    el.setAttribute("data-jump", "true");
    if (rank === 4) el.setAttribute("data-particles", "true");
  }, [rank, done, total, motionKey]);

  return (
    <svg
      ref={frame}
      className="clover-frame shrink-0 overflow-visible"
      width="52"
      height="52"
      viewBox={stage.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={LABEL[rank]}
    >
      <g className="clover-body" dangerouslySetInnerHTML={{ __html: stage.body }} />
      {stage.particles.map((p, i) => (
        <g key={`${rank}-${i}`} className="clover-particle" style={{ "--i": i } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: p }} />
      ))}
    </svg>
  );
}
