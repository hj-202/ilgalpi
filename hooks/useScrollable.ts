"use client";

import { useSyncExternalStore } from "react";

/** 문서 콘텐츠가 스크롤 영역(화면)보다 큰지. 콘텐츠 높이·화면 크기가 바뀌면 자동으로 갱신된다 */
function subscribe(onChange: () => void) {
  const observer = new ResizeObserver(onChange);
  observer.observe(document.body);
  observer.observe(document.documentElement);
  window.addEventListener("resize", onChange);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", onChange);
  };
}

const snapshot = () => document.documentElement.scrollHeight - document.documentElement.clientHeight > 1;

export function useScrollable(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
