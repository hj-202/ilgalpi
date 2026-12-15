"use client";

import { useId, useLayoutEffect, useRef } from "react";
import type { ProgressTier } from "@/lib/progress";

/*
 * 달성률 카드의 깃발. 모양은 Figma MVP v1.1 원본(public/icons/icon_flag_default·completed.svg)과 같고,
 * 천·하이라이트·파티클을 따로 움직이려고 인라인 SVG로 옮겼다(path·컬러·그라데이션·48×48 크기 그대로).
 * 모션은 design-references/prototypes/ilgalpi_progress_motion_v3.html 기준이다.
 */

const STAGE: Record<ProgressTier, number> = { start: 0, early: 1, middle: 2, near: 3, done: 4 };
/** 천의 왼쪽 끝(깃대)에서 오른쪽 끝까지의 거리. 펄럭임 진폭(px)을 기울기 각도로 바꿀 때 쓴다 */
const CLOTH_SPAN = 28.9;
const CLOTH_ORIGIN = "9.3px 0px";

/** 100% 완료 깃발(Figma 프로그레스바_04완료 · 깃발icon_완료 470:18136 원본): 천·깃대 받침·하이라이트만 골드, 나머지(깃대·파티클)는 다른 단계와 같다 */
const GOLD = {
  cloth: ["#AD8C24", "#F5D75E"],
  base: ["#F5D75E", "#AD8C24"],
  highlight: "#FFFBEA",
  clothPath: "M15.4517 6.65027C15.5055 6.64508 15.5595 6.64245 15.6135 6.64202C17.2085 6.62884 18.8034 6.63888 20.3984 6.63777C20.4377 6.63769 20.4771 6.63871 20.5163 6.64219C20.5902 6.63888 20.6641 6.63692 20.738 6.63633C22.3826 6.62357 24.028 6.64228 25.6726 6.63998C28.9557 6.63548 32.2388 6.64627 35.5219 6.64619C36.2338 6.6461 36.6276 6.62714 37.19 7.09367C37.6398 7.46668 37.8577 8.07826 37.8066 8.65158C37.743 9.36561 37.3337 10.0462 36.9024 10.6023C36.5396 11.0698 36.175 11.5365 35.7828 11.9796C35.3238 12.498 34.6205 13.2733 34.1298 13.7951C33.4321 14.5369 32.7909 15.0599 32.7852 16.1535C32.7819 16.7768 33.0596 17.2939 33.4729 17.742C33.7798 18.0747 34.1048 18.3881 34.4063 18.7266C34.682 19.036 34.9721 19.3374 35.2329 19.6597C35.5267 20.0227 35.8166 20.3888 36.1006 20.7594C36.1007 20.7596 36.1467 20.8213 36.1467 20.8213C36.6138 21.4626 37.064 22.1163 37.4872 22.7873C38.036 23.6571 38.3115 24.3286 37.7362 25.2653C37.4524 25.7271 36.7791 26.0945 36.2412 26.116C36.1777 26.1185 36.1147 26.1211 36.0513 26.1217C35.3494 26.1285 34.6457 26.1158 33.9436 26.1141C30.7471 26.1064 27.5506 26.1246 24.3541 26.1149C23.1687 26.1113 21.9833 26.0981 20.7979 26.1014C20.7977 26.1014 20.7282 26.1011 20.728 26.1011C20.6854 26.1005 20.6429 26.0972 20.6005 26.0943C20.5732 26.0974 20.5458 26.0994 20.5183 26.0992C19.4095 26.0944 18.3007 26.1137 17.1918 26.1114C17.1673 26.1114 17.1427 26.1099 17.1182 26.1082C16.9165 26.114 16.7145 26.1126 16.5126 26.1126C14.152 26.1124 11.7909 26.119 9.4303 26.1077L9.31832 26.1061C9.31679 24.9429 9.32589 23.7796 9.31866 22.6164C9.29502 18.7906 9.31985 14.9647 9.31679 11.1389C9.3156 9.66388 9.30574 8.18785 9.31781 6.71302C9.31824 6.66812 9.33703 6.67314 9.37605 6.66498C9.44067 6.66005 9.50538 6.65622 9.57016 6.65588C11.0651 6.64933 12.5603 6.65036 14.0553 6.64593C14.4948 6.64466 14.9344 6.6433 15.3739 6.64432C15.4 6.6444 15.4258 6.64695 15.4517 6.65027Z",
} as const;

/** 레퍼런스의 wave(): 진폭이 사인 곡선으로 커졌다 줄어드는 펄럭임. 천은 깃대를 고정한 채 기울이고, 하이라이트는 조금 더 따라간다 */
function wave(amplitude: number, cycles: number) {
  const cloth: Keyframe[] = [];
  const highlight: Keyframe[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    const envelope = Math.sin(p * Math.PI) * amplitude;
    const y = Math.sin(p * Math.PI * 2 * cycles) * envelope;
    const z = Math.sin(p * Math.PI * 2 * cycles - 1.1) * envelope * 0.65;
    const skew = `skewY(${((Math.atan(y / CLOTH_SPAN) * 180) / Math.PI).toFixed(3)}deg)`;
    cloth.push({ offset: p, transform: skew });
    highlight.push({ offset: p, transform: `${skew} translateY(${(z * 0.25).toFixed(3)}px)` });
  }
  return { cloth, highlight };
}

type Props = {
  tier: ProgressTier;
  done: number;
  total: number;
  /**
   * 모션을 켜는 키(보고 있는 날짜). 같은 키에서 완료 수가 늘어 단계가 오를 때만 1회 재생한다.
   * 키가 바뀌거나(날짜 이동) 처음 그려질 때는 재생하지 않는다. 없으면 정적인 아이콘이다.
   */
  motionKey?: string;
};

export default function ProgressFlag({ tier, done, total, motionKey }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const complete = tier === "done";
  const flag = useRef<SVGGElement>(null);
  const cloth = useRef<SVGPathElement>(null);
  const highlight = useRef<SVGRectElement>(null);
  const rays = useRef<SVGGElement>(null);
  const star = useRef<SVGPathElement>(null);
  const square = useRef<SVGPathElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const running = useRef<Animation[]>([]);
  const last = useRef<{ key?: string; done: number; rank: number } | null>(null);

  const stop = () => {
    running.current.forEach((a) => a.cancel());
    running.current = [];
  };
  useLayoutEffect(() => stop, []);

  useLayoutEffect(() => {
    const rank = STAGE[tier];
    const before = last.current;
    last.current = { key: motionKey, done, rank };
    if (!before || before.key !== motionKey) return stop(); // 처음 그려졌거나 다른 날짜
    if (done < before.done || rank < before.rank) return stop(); // 완료 취소
    if (!motionKey || total <= 0 || done <= before.done || rank <= before.rank) return; // 단계가 오르지 않았으면 진행 중인 모션은 그대로 둔다
    stop(); // 연속으로 체크하면 이전 모션을 끝내고 새로 시작한다
    if (rank === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const run = (el: Element | null, frames: Keyframe[], duration: number, options: KeyframeAnimationOptions = {}) => {
      if (el) running.current.push(el.animate(frames, { duration, easing: "ease-in-out", fill: "backwards", ...options }));
    };
    if (rank === 1) run(flag.current, [{ transform: "rotate(0deg)" }, { transform: "rotate(-6deg)" }, { transform: "rotate(3deg)" }, { transform: "rotate(0deg)" }], 440);
    if (rank === 2 || rank === 3) {
      const w = rank === 2 ? wave(2.1, 1.4) : wave(2.8, 2);
      const duration = rank === 2 ? 560 : 670;
      run(cloth.current, w.cloth, duration, { easing: "linear" });
      run(highlight.current, w.highlight, duration, { easing: "linear" });
    }
    if (rank === 3) {
      run(rays.current, [{ opacity: 0, transform: "translate(-2px,1px)" }, { opacity: 0.75, offset: 0.35 }, { opacity: 0, transform: "translate(2px,-1px)" }], 380, { delay: 180 });
    }
    if (rank === 4) {
      run(flag.current, [
        { transform: "translateY(0)", offset: 0 },
        { transform: "translateY(-8px)", offset: 0.23 },
        { transform: "translateY(0)", offset: 0.43 },
        { transform: "translateY(-3.5px)", offset: 0.61 },
        { transform: "translateY(0)", offset: 0.8 },
        { transform: "translateY(0)", offset: 1 },
      ], 880);
      // 청록 → 주황 → 노랑 순서로 150ms부터 130ms 간격. 끝난 뒤에는 정적인 파티클 상태가 그대로 남는다
      [stroke.current, star.current, square.current].forEach((el, i) => {
        if (el instanceof SVGElement) {
          el.style.transformBox = "fill-box";
          el.style.transformOrigin = "center";
        }
        run(el, [
          { opacity: 0, transform: "translate(-6px,5px) scale(.2)" },
          { opacity: 1, transform: "translate(1px,-2px) scale(1.2)", offset: 0.65 },
          { opacity: 1, transform: "translate(0,0) scale(1)" },
        ], 390, { delay: 150 + i * 130, easing: "ease-out" });
      });
    }
  }, [tier, done, total, motionKey]);

  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden className="shrink-0 overflow-visible">
      <g ref={flag} style={{ transformOrigin: "7.5px 46px" }}>
        <path ref={cloth} style={{ transformOrigin: CLOTH_ORIGIN }} d={complete ? GOLD.clothPath : "M15.4519 6.65027C15.5057 6.64508 15.5597 6.64245 15.6138 6.64202C17.2088 6.62884 18.8036 6.63888 20.3986 6.63777C20.438 6.63769 20.4774 6.63871 20.5166 6.64219C20.5904 6.63888 20.6643 6.63692 20.7382 6.63633C22.3828 6.62357 24.0282 6.64228 25.6729 6.63998C28.9559 6.63548 32.2391 6.64627 35.5221 6.64619C36.234 6.6461 36.6278 6.62714 37.1903 7.09367C37.6401 7.46668 37.8579 8.07826 37.8068 8.65158C37.7432 9.36561 37.334 10.0462 36.9026 10.6023C36.5399 11.0698 36.1753 11.5365 35.783 11.9796C35.3241 12.498 34.6208 13.2733 34.1301 13.7951C33.4324 14.5369 32.7911 15.0599 32.7854 16.1535C32.7821 16.7768 33.0598 17.2939 33.4732 17.742C33.78 18.0747 34.1051 18.3881 34.4065 18.7266C34.6822 19.036 34.9723 19.3374 35.2331 19.6597C35.527 20.0227 35.8168 20.3888 36.1009 20.7594C36.101 20.7596 36.147 20.8213 36.147 20.8213C36.6141 21.4626 37.0642 22.1163 37.4874 22.7873C38.0362 23.6571 38.3118 24.3286 37.7364 25.2653C37.4527 25.7271 36.7794 26.0945 36.2414 26.116C36.178 26.1185 36.115 26.1211 36.0516 26.1217C35.3497 26.1285 34.6459 26.1158 33.9439 26.1141C30.7474 26.1064 27.5508 26.1246 24.3543 26.1149C23.169 26.1113 21.9836 26.0981 20.7982 26.1014C20.798 26.1014 20.7284 26.1011 20.7283 26.1011C20.6857 26.1005 20.6432 26.0972 20.6007 26.0943C20.5734 26.0974 20.5461 26.0994 20.5186 26.0992C19.4097 26.0944 18.3009 26.1137 17.1921 26.1114C17.1675 26.1114 17.1429 26.1099 17.1185 26.1082C16.9167 26.114 16.7148 26.1126 16.5128 26.1126C14.1522 26.1124 11.7912 26.119 9.43054 26.1077L9.31857 26.1061C9.31703 24.9429 9.32613 23.7796 9.3189 22.6164C9.29527 18.7906 9.3201 14.9647 9.31703 11.1389C9.31584 9.66388 9.30598 8.18785 9.31806 6.71302C9.31848 6.66812 9.33727 6.67314 9.3763 6.66498C9.44092 6.66005 9.50562 6.65622 9.57041 6.65588C11.0653 6.64933 12.5606 6.65036 14.0555 6.64593C14.495 6.64466 14.9347 6.6433 15.3742 6.64432C15.4002 6.6444 15.426 6.64695 15.4519 6.65027Z"} fill={`url(#${id}g0)`} />
        <path d="M5.5 5C5.5 3.89543 6.39543 3 7.5 3V3C8.60457 3 9.5 3.89543 9.5 5V43H5.5V5Z" fill="#2E333B" />
        <path d="M11 42C11.4142 42 11.75 42.3358 11.75 42.75V44.2666C13.016 44.4098 13.9998 45.4839 14 46.7881C14 46.9049 13.9049 47 13.7881 47H1.21191C1.09508 47 1 46.9049 1 46.7881C1.00019 45.4839 1.98401 44.4098 3.25 44.2666V42.75C3.25 42.3358 3.58579 42 4 42H11Z" fill={`url(#${id}g1)`} />
        <rect ref={highlight} style={{ transformOrigin: CLOTH_ORIGIN }} x="12.5" y="9.5" width="7.5" height="3" rx="1.5" fill={complete ? GOLD.highlight : "#EAF8FB"} />
      </g>
      {/* 3단계의 짧은 강조선(모션 중에만 나타난다) */}
      <g ref={rays} stroke="#34a9bd" strokeWidth="1.5" strokeLinecap="round" opacity="0">
        <path d="M40 2l2 -3M44 7l4 -1M44 12l3 1" />
      </g>
      {complete && (
        <>
          <path ref={star} d="M43.942 4.25239L43.2327 2.22036C43.0366 1.65962 42.2434 1.65962 42.0473 2.22036L41.338 4.25239C41.2749 4.43286 41.1331 4.57546 40.9526 4.63785L38.9206 5.34713C38.3598 5.5432 38.3598 6.33641 38.9206 6.53248L40.9526 7.24176C41.1331 7.30489 41.2757 7.44674 41.338 7.62722L42.0473 9.65925C42.2434 10.22 43.0366 10.22 43.2327 9.65925L43.942 7.62722C44.0051 7.44674 44.1469 7.30415 44.3274 7.24176L46.3594 6.53248C46.9202 6.33641 46.9202 5.5432 46.3594 5.34713L44.3274 4.63785C44.1469 4.57472 44.0043 4.43286 43.942 4.25239Z" fill={`url(#${id}g2)`} />
          <path ref={square} d="M45.9106 16.0498H44.4901C43.8883 16.0498 43.4004 15.5619 43.4004 14.9601V13.5396C43.4004 12.9377 43.8883 12.4498 44.4901 12.4498H45.9106C46.5125 12.4498 47.0004 12.9377 47.0004 13.5396V14.9601C47.0004 15.5619 46.5125 16.0498 45.9106 16.0498Z" fill={`url(#${id}g3)`} />
          <path ref={stroke} d="M35.2731 4.33054C34.9121 4.56071 34.4326 4.56271 34.0611 4.30002C33.5706 3.95371 33.455 3.27218 33.8027 2.78198C33.9228 2.61162 35.0299 1.10364 36.8185 0.587186C37.396 0.420688 37.9984 0.753103 38.1658 1.33008C38.3323 1.90759 37.9998 2.51003 37.4229 2.67736C36.3473 2.98784 35.5834 4.03186 35.5761 4.0424C35.4925 4.16139 35.3896 4.25749 35.2737 4.33137L35.2731 4.33054Z" fill={`url(#${id}g4)`} />
        </>
      )}
      <defs>
        <linearGradient id={`${id}g0`} x1="38.2213" y1="16.7572" x2="9.08801" y2="16.0329" gradientUnits="userSpaceOnUse">
          <stop stopColor={complete ? GOLD.cloth[0] : "#1AA3C1"} />
          <stop offset="1" stopColor={complete ? GOLD.cloth[1] : "#72CDDF"} />
        </linearGradient>
        <linearGradient id={`${id}g1`} x1="7.5" y1="41.75" x2="7" y2="47.5" gradientUnits="userSpaceOnUse">
          <stop stopColor={complete ? GOLD.base[0] : "#72CDDF"} />
          <stop offset="1" stopColor={complete ? GOLD.base[1] : "#117E99"} />
        </linearGradient>
        <linearGradient id={`${id}g2`} x1="38.5002" y1="5.9398" x2="46.7806" y2="5.9398" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDBA74" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id={`${id}g3`} x1="43.72" y1="12.7693" x2="46.6816" y2="15.7309" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5D75E" />
          <stop offset="1" stopColor="#E9AD16" />
        </linearGradient>
        <linearGradient id={`${id}g4`} x1="34" y1="1.49976" x2="37.75" y2="4.49976" gradientUnits="userSpaceOnUse">
          <stop offset="0.10874" stopColor="#72CDDF" />
          <stop offset="1" stopColor="#1AA3C1" />
        </linearGradient>
      </defs>
    </svg>
  );
}
