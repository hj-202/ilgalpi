import Image from "next/image";
import { Logo } from "./icons";
import ProfileHint from "./ProfileHint";

/**
 * 공통 상단 헤더(Figma `navigation_top`): 높이 64 · 좌우 20 · 흰 배경. 화면 상단에 붙어 스크롤해도 보인다.
 * 홈·주간/월간·추천 결과는 `HomeHeader`, 나의 기록과 하위 화면은 `PageHeader`를 쓴다.
 */
const BAR = "sticky top-0 z-20 flex h-16 shrink-0 items-center bg-white px-5";

/** 로고(홈으로 이동) + 오른쪽 프로필 아이콘(나의 기록으로 이동) */
export function HomeHeader({ onHome, onProfile, today }: { onHome: () => void; onProfile: () => void; today: string }) {
  return (
    <header className={`${BAR} justify-between`}>
      <h1 className="flex">
        <button type="button" onClick={onHome} aria-label="일갈피 홈으로 이동" className="relative flex after:absolute after:-inset-y-2.5 after:inset-x-0 after:content-['']">
          <Logo />
        </button>
      </h1>
      {/* 아이콘은 24px, 터치 영역은 44px(레이아웃 폭은 24px라 오른쪽 여백 20이 유지된다) */}
      <button type="button" onClick={onProfile} aria-label="나의 기록" className="-mx-[10px] grid h-11 w-11 place-items-center rounded-full active:bg-chip">
        <Image src="/icons/icon_user.svg" width={24} height={24} alt="" aria-hidden unoptimized className="shrink-0" />
      </button>
      <ProfileHint today={today} />
    </header>
  );
}

/** 뒤로가기(왼쪽 24px 아이콘) + 가운데 타이틀(20 Bold) + 오른쪽 홈 아이콘(24px · 터치 44px). 타이틀은 헤더 가운데에 고정이라 양쪽 아이콘과 무관하다 */
export function PageHeader({ title, onBack, backLabel, onHome, muted = false }: { title: string; onBack: () => void; backLabel: string; onHome: () => void; muted?: boolean }) {
  return (
    <header className={`${BAR} justify-between ${muted ? "bg-surface-muted!" : ""}`}>
      <button type="button" onClick={onBack} aria-label={backLabel} className="-mx-[10px] grid h-11 w-11 place-items-center rounded-full active:bg-chip">
        <Image src="/icons/icon_back.svg" width={24} height={24} alt="" aria-hidden unoptimized className="shrink-0 -scale-x-100" />
      </button>
      <h1 className="pointer-events-none absolute inset-x-16 truncate text-center text-head-sm font-bold text-ink">{title}</h1>
      <button type="button" onClick={onHome} aria-label="오늘의 할 일로 이동" className="-mx-[10px] grid h-11 w-11 place-items-center rounded-full active:bg-chip">
        <Image src="/icons/icon_home.svg" width={24} height={24} alt="" aria-hidden unoptimized className="shrink-0" />
      </button>
    </header>
  );
}
