"use client";

import { useEffect, useRef, useState } from "react";
import { MenuIcon } from "./icons";
import { HomeIcon, RecordIcon } from "./ui";

export type MainView = "home" | "records";

const ITEMS = [
  ["home", "홈", HomeIcon],
  ["records", "내 기록", RecordIcon],
] as const;

/** 헤더 오른쪽 메뉴: 홈 / 내 기록 이동 */
export default function NavMenu({ current, onSelect }: { current: MainView; onSelect: (view: MainView) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="메뉴"
        aria-expanded={open}
        aria-controls="main-menu"
        className="-m-2.5 grid h-11 w-11 place-items-center text-ink"
      >
        <MenuIcon />
      </button>
      {open && (
        <nav id="main-menu" aria-label="주요 화면" className="absolute right-0 top-full z-40 mt-3 w-40 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[0_6px_20px_rgba(0,0,0,0.1)]">
          {ITEMS.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              aria-current={current === key ? "page" : undefined}
              onClick={() => {
                setOpen(false);
                onSelect(key);
              }}
              className={`flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-body-md active:bg-chip ${current === key ? "font-bold text-primary-ink" : "text-ink"}`}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
