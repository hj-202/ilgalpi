"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 안내 말풍선(Figma `Tooltip/Tooltip` 242:18527 프레임).
 * 좌우 12 · 상하 8 · r8 · 14/19.6 Medium · 자간 0, 꼬리 17.887×5.927(영역 높이 8).
 * 배경·꼬리는 Emerald 700(`--color-tooltip`) 단색(불투명 100%), 글자는 White. 아래 화면의 터치는 가로채지 않는다.
 */
const TOOLTIP_FILL = "bg-tooltip";

/** Figma 꼬리(`Arrow`, 17.887×5.927) 아랫변 윤곽. 오른쪽 위 모서리(17.887,0)에서 시작해 왼쪽 위 모서리(0,0)로 끝난다 */
const TAIL_PATH =
  "C16.8045 0 16.2631 0 15.7602 0.133056 C15.3146 0.250961 14.8927 0.445007 14.5132 0.706626 C14.0848 1.00186 13.7325 1.41289 13.0279 2.23493 L11.3732 4.16544 C10.5362 5.14193 10.1177 5.63017 9.61973 5.80906 C9.18264 5.96607 8.70453 5.96607 8.26744 5.80906 C7.76944 5.63017 7.35095 5.14193 6.51397 4.16545 L4.85924 2.23494 C4.15463 1.41289 3.80232 1.00187 3.37402 0.706626 C2.99448 0.445007 2.57258 0.250961 2.12695 0.133056 C1.62405 0 1.0827 0 0 0";
const TAIL_W = 17.8872;
const TAIL_H = 5.927;
const TAIL_BOX_H = 8; // 꼬리 영역 높이(꼬리 5.927 + 아래 여백)
/** 아래 꼬리 말풍선에서 실제 꼬리 끝은 컴포넌트 아래 가장자리보다 이만큼(≈2.07px) 위에 있다 */
export const TAIL_TIP_INSET = TAIL_BOX_H - TAIL_H;

/** 꼬리 윤곽 좌표를 (dx, dy)만큼 옮긴다(숫자 쌍은 x, y 순서) */
function shiftTail(d: string, dx: number, dy: number): string {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, (n) => String(+(Number(n) + (i++ % 2 === 0 ? dx : dy)).toFixed(4)));
}

/** 캡슐(w×h)과 꼬리 하나를 이은 외곽선(꼬리는 아래쪽, 가로 중심 `cx`). 본체와 꼬리 사이에 이음매가 없다 */
export function tooltipPath(w: number, h: number, cx = w / 2): string {
  const r = h / 2;
  const tx = Math.min(Math.max(cx - TAIL_W / 2, r), w - r - TAIL_W);
  return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${+(tx + TAIL_W).toFixed(4)}${shiftTail(TAIL_PATH, tx, h)}H${r}A${r} ${r} 0 0 1 ${r} 0Z`;
}

/**
 * 캡슐 말풍선 본체. 반투명 배경·블러는 요소 하나에 한 번만 적용하고, 본체+꼬리를 이은 SVG 경로를 마스크로 써서 한 덩어리로 그린다
 * (두 레이어를 겹칠 때 생기는 경계선·색 겹침이 없다). 크기는 렌더된 요소를 측정해 경로를 만든다.
 * tail="down"은 아래쪽 꼬리, "up"은 위쪽 꼬리(경로를 상하 반전). tailFromRight는 up/down 공통으로 오른쪽 끝에서 꼬리 중심까지의 거리(없으면 가운데).
 */
export default function Bubble({ tail = "down", tailFromRight, children }: { tail?: "down" | "up"; tailFromRight?: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) => (prev && prev.w === r.width && prev.h === r.height ? prev : { w: r.width, h: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mask = size
    ? `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='${size.w}' height='${size.h}' viewBox='0 0 ${size.w} ${size.h}'><path ${
          tail === "up" ? `transform='translate(0 ${size.h}) scale(1 -1)' ` : ""
        }d='${tooltipPath(size.w, size.h - TAIL_BOX_H, tailFromRight === undefined ? undefined : size.w - tailFromRight)}'/></svg>`,
      )}")`
    : undefined;
  return (
    <div
      ref={ref}
      className={`min-w-16 px-4 ${tail === "up" ? "pb-2 pt-4" : "pb-4 pt-2"} text-center text-body-md font-medium tracking-[0em] text-white ${TOOLTIP_FILL}`}
      style={{
        visibility: size ? "visible" : "hidden",
        maskImage: mask,
        WebkitMaskImage: mask,
        maskSize: size ? `${size.w}px ${size.h}px` : undefined,
        WebkitMaskSize: size ? `${size.w}px ${size.h}px` : undefined,
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }}
    >
      {children}
    </div>
  );
}
