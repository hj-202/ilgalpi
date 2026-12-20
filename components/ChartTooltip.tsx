"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * 나의 기록 그래프 말풍선. 본체와 아래 꼬리를 하나의 SVG Path(채움 + 1px 외곽선)로 그려
 * 연결부에 단차·중첩선·이중 테두리가 생기지 않는다. 텍스트는 별도 DOM이라 동적으로 렌더된다.
 * 시안(Figma 톤앤매너 12/20): 높이 32 · 라운드 9 · 1px Emerald 200 · 꼬리는 9px 사각형을 45° 회전한 모양(깊이 약 5px) · 그림자 0 2 3.
 * 너비는 기본 58px이고 글자가 더 길면 늘어난다(숫자 자릿수 가변). 너비가 바뀌면 Path를 다시 계산한다.
 */

export const TOOLTIP_H = 32;
const RADIUS = 9;
const TAIL_HALF = 5; // 꼬리 밑변 반폭 = 깊이(45° 경사)
const MIN_W = 58;

/** 외곽선(1px)의 중심선을 따르는 닫힌 경로: 본체 라운드 사각형 + 아래 중앙 꼬리가 하나의 윤곽으로 이어진다 */
export function tooltipPath(width: number, height = TOOLTIP_H): string {
  const s = 0.5; // 선 두께 1px의 절반 안쪽
  const r = RADIUS - s;
  const left = s;
  const right = width - s;
  const top = s;
  const bottom = height - s;
  const cx = width / 2;
  const f = (n: number) => +n.toFixed(3);
  return [
    `M${f(left + r)} ${top}`,
    `H${f(right - r)}`,
    `A${r} ${r} 0 0 1 ${f(right)} ${f(top + r)}`,
    `V${f(bottom - r)}`,
    `A${r} ${r} 0 0 1 ${f(right - r)} ${f(bottom)}`,
    `H${f(cx + TAIL_HALF)}`,
    `L${f(cx)} ${f(bottom + TAIL_HALF)}`,
    `L${f(cx - TAIL_HALF)} ${f(bottom)}`,
    `H${f(left + r)}`,
    `A${r} ${r} 0 0 1 ${f(left)} ${f(bottom - r)}`,
    `V${f(top + r)}`,
    `A${r} ${r} 0 0 1 ${f(left + r)} ${f(top)}`,
    "Z",
  ].join("");
}

export default function ChartTooltip({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const box = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(MIN_W);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.round(el.getBoundingClientRect().width * 100) / 100));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <span
      ref={box}
      aria-hidden
      className="absolute left-1/2 z-[1] flex w-max min-w-[58px] -translate-x-1/2 items-center justify-center px-[11px] text-caption-md font-bold text-chart-tooltip-ink"
      style={{ height: TOOLTIP_H, ...style }}
    >
      <svg
        width={width}
        height={TOOLTIP_H + TAIL_HALF + 1}
        viewBox={`0 0 ${width} ${TOOLTIP_H + TAIL_HALF + 1}`}
        className="pointer-events-none absolute left-0 top-0 overflow-visible drop-shadow-[0_2px_6px_rgba(0,0,0,0.07)]"
        aria-hidden
      >
        <path d={tooltipPath(width)} fill="var(--color-white)" stroke="var(--color-primary-border)" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}
