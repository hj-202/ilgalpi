"use client";

import { useEffect, useRef, useState } from "react";
import { CONTEXT_MAX } from "@/lib/constants";
import Textarea from "./Textarea";
import { ChevronIcon } from "./ui";

const GUIDE = "추천에 반영하고 싶은 조건이나 상황을 알려주세요.";

/**
 * 홈의 '추가 상황 (선택)' 아코디언. 선택한 날짜의 할 일 전체에 적용하는 추천 조건이다.
 * 기본은 접힘이고, 접힌 상태에서 입력값이 있으면 안내 문구 대신 내용 일부를 보여준다.
 */
export default function ContextSection({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    // 펼친 입력창이 하단 고정 버튼 뒤에 가리지 않게 한다
    if (open) section.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  return (
    <section
      ref={section}
      aria-label="추가 상황"
      className="flex scroll-mb-[calc(112px+env(safe-area-inset-bottom))] flex-col gap-3"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="context-panel"
          onClick={() => setOpen(!open)}
          className="flex w-full flex-col gap-1 text-left"
        >
          <span className="flex w-full items-center justify-between gap-3">
            <span className="text-head-xs font-bold">
              추가 상황 <span className="text-body-lg font-normal text-subtle">(선택)</span>
            </span>
            <span className="text-faint">
              <ChevronIcon dir={open ? "up" : "down"} size={24} />
            </span>
          </span>
          {!open && <span className="block w-full truncate text-body-md font-normal text-secondary">{value.trim() || GUIDE}</span>}
        </button>
      </h2>
      {open && (
        <div id="context-panel">
          <Textarea
            value={value}
            onValueChange={onChange}
            maxLength={CONTEXT_MAX}
            aria-label="추가 상황"
            placeholder="예: 자료 정리를 먼저 끝내야 보고서를 작성할 수 있어요."
          />
        </div>
      )}
    </section>
  );
}
