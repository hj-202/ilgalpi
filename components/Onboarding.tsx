"use client";

import { useEffect, useRef, useState } from "react";
import { finishOnboarding } from "@/hooks/useAppStore";
import { trackOnboardingStep } from "@/lib/analytics";
import Button, { TextButton } from "./Button";
import { PREVIEWS } from "./onboarding/Previews";
import { introSub, introTitle } from "./ui";

/*
 * 최초 방문 시 4장. 예시 그래픽은 화면 전용이며 저장소에 저장되지 않는다.
 * 온보딩 완료 여부(ilgalpi:onboarded)는 로그인 여부와 별개로 관리한다.
 * 시각화는 components/onboarding/Previews.tsx의 정적 미리보기(샘플 데이터)이다.
 */
const SLIDES = [
  { title: "간편한 할 일 등록", sub: ["생각나는 일을 적고", "필요한 조건만 선택해요"] },
  { title: "나에게 맞는 우선순위", sub: ["마감과 중요도, 소요 시간을 고려해", "추천 순서와 이유를 알려드려요"] },
  { title: "하나씩 해내는 즐거움", sub: ["할 일을 완료할 때마다", "캘린더에 하루의 성취가 쌓여요"] },
  { title: "한눈에 보는 성취 기록", sub: ["주간·월간 완료율을 통해", "얼마나 꾸준히 해냈는지 살펴봐요"] },
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const last = index === SLIDES.length - 1;

  // 스와이프·스크롤 애니메이션 도중의 중간 값은 제외하고, 잠시 머문 슬라이드만 '본 것'으로 기록한다
  useEffect(() => {
    const t = setTimeout(() => trackOnboardingStep((index + 1) as 1 | 2 | 3 | 4), 500);
    return () => clearTimeout(t);
  }, [index]);

  const goTo = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
    setIndex(i);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" && index < SLIDES.length - 1) goTo(index + 1);
    if (e.key === "ArrowLeft" && index > 0) goTo(index - 1);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="일갈피 소개" onKeyDown={onKey} className="fixed inset-0 z-50 flex justify-center bg-page">
      <div className="relative flex h-full w-full max-w-[480px] flex-col bg-[linear-gradient(180deg,var(--color-white)_0%,var(--color-blue-50)_42%,var(--color-white)_100%)]">
        <div className="flex h-14 shrink-0 items-center justify-end px-4">
          <TextButton onClick={() => finishOnboarding("skipped")} className="min-h-[44px] px-3 text-body-md">
            건너뛰기
          </TextButton>
        </div>

        <div
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto"
        >
          {SLIDES.map((s, i) => {
            const Preview = PREVIEWS[i];
            return (
              <section key={s.title} aria-label={`${i + 1}/${SLIDES.length}`} className="flex min-h-0 w-full shrink-0 snap-center flex-col items-center justify-center px-6 pb-2 text-center">
                <div className="h-[min(50dvh,440px)] min-h-0 w-full shrink pb-1">
                  <Preview />
                </div>
                <h1 className={`mt-5 min-[700px]:mt-8 ${introTitle}`}>{s.title}</h1>
                <p className={`mt-3 ${introSub}`}>
                  {s.sub.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </p>
              </section>
            );
          })}
        </div>

        <div className="shrink-0 px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
          <div className="mb-6 flex items-center justify-center gap-2" role="tablist" aria-label="소개 페이지">
            {SLIDES.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${i + 1}번째 소개`}
                onClick={() => goTo(i)}
                className={`relative h-2 rounded-full transition-all after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] ${i === index ? "w-5 bg-primary" : "w-2 bg-border"}`}
              />
            ))}
          </div>
          <Button size="large" onClick={() => (last ? finishOnboarding("completed") : goTo(index + 1))} className="w-full">
            {last ? "시작하기" : "다음"}
          </Button>
        </div>
      </div>
    </div>
  );
}
