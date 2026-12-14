"use client";

import Image from "next/image";
import { useEffect } from "react";

/** 토스트가 화면에 머무는 시간(ms). globals.css의 `completion-toast` 애니메이션 길이와 같다 */
export const TOAST_MS = 3000;

/**
 * 오늘 할 일을 모두 끝냈을 때의 축하 토스트(Dark Gray 캡슐 · 24px 콘페티 · Hug).
 * 배경은 디자인 시스템의 Gray/800(#30353D) 100% 단색이다(반투명·블러·오버레이 없음).
 * 고정 하단 CTA 영역의 위쪽 모서리에서 20px 위, 콘텐츠 영역 가운데에 놓인다(레이아웃을 밀지 않고 CTA를 가리지 않는다).
 * 부모가 `key`로 이벤트마다 새로 마운트하면 3초 뒤 `onDone`으로 정리된다.
 */
export default function CompletionToast({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, TOAST_MS);
    return () => window.clearTimeout(id);
  }, [onDone]);
  return (
    <div role="status" className="pointer-events-none absolute bottom-full left-1/2 mb-5 -translate-x-1/2">
      <p className="completion-toast flex items-center gap-2 whitespace-nowrap rounded-full bg-gray-800 px-4 py-3 text-body-md font-semibold tracking-[-0.01em] text-white">
        <Image src="/icons/icon_confetti.svg" width={24} height={24} alt="" aria-hidden unoptimized className="shrink-0" />
        오늘 할 일을 모두 끝냈어요!
      </p>
    </div>
  );
}
