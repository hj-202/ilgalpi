"use client";

import { useState, type ReactNode } from "react";
import BottomSheet, { SheetBody, useSheetClose } from "./BottomSheet";
import Button from "./Button";
import ConditionFields, { type ConditionValue } from "./ConditionFields";
import { DueCalendar, DueTimeField } from "./DueSheet";
import { AssetIcon, ResetIcon } from "./icons";
import { ChevronIcon, HeaderCloseButton } from "./ui";

/**
 * 할 일 추가·할 일 수정이 함께 쓰는 단일 바텀시트. 오버레이·핸들·패널은 하나이고
 * 조건 편집 화면 ↔ 완료 기한 화면은 안쪽 콘텐츠만 전환된다(시트가 다시 올라오지 않는다).
 * 편집 값(cond·제목 등)은 부모가 들고 있어 화면을 오가도 유지되고, 부모의 확인(저장·적용) 전에는 아무것도 저장하지 않는다.
 * 완료 기한 화면의 `적용하기`는 편집 중인 조건에만 반영하고 편집 화면으로 돌아간다. 뒤로 가기는 변경 없이 복귀, X·배경·Esc(편집 화면)는 전체를 닫는다.
 */
export function ConditionSheetFrame({
  title,
  titleId,
  cond,
  onCond,
  today,
  top,
  bottom,
  error,
  confirmLabel,
  confirmDisabled,
  secondary,
  onConfirm,
  onClose,
}: {
  title: string;
  titleId: string;
  cond: ConditionValue;
  onCond: (next: ConditionValue) => void;
  today: string;
  /** 조건 선택 위에 둘 입력(예: 할 일 제목) */
  top?: ReactNode;
  /** 조건 선택 아래에 둘 입력(예: 프로젝트) */
  bottom?: ReactNode;
  error: string | null;
  confirmLabel: string;
  confirmDisabled?: boolean;
  /** 하단 왼쪽 버튼. 생략하면 `취소`(닫기) */
  secondary?: { label: string; icon?: ReactNode; onClick: () => void };
  /** false를 돌려주면(검증·저장 실패) 닫지 않는다 */
  onConfirm: () => boolean | void;
  onClose: () => void;
}) {
  const [view, setView] = useState<"edit" | "due">("edit");
  return (
    <BottomSheet
      labelledBy={titleId}
      onClose={onClose}
      focusKey={view}
      onEscape={() => {
        if (view !== "due") return false;
        setView("edit");
        return true;
      }}
    >
      <FrameBody
        view={view}
        setView={setView}
        {...{
          title,
          titleId,
          cond,
          onCond,
          today,
          top,
          bottom,
          error,
          confirmLabel,
          confirmDisabled,
          secondary,
          onConfirm,
        }}
      />
    </BottomSheet>
  );
}

function FrameBody({
  view,
  setView,
  title,
  titleId,
  cond,
  onCond,
  today,
  top,
  bottom,
  error,
  confirmLabel,
  confirmDisabled,
  secondary,
  onConfirm,
}: {
  view: "edit" | "due";
  setView: (v: "edit" | "due") => void;
  title: string;
  titleId: string;
  cond: ConditionValue;
  onCond: (next: ConditionValue) => void;
  today: string;
  top?: ReactNode;
  bottom?: ReactNode;
  error: string | null;
  confirmLabel: string;
  confirmDisabled?: boolean;
  secondary?: { label: string; icon?: ReactNode; onClick: () => void };
  onConfirm: () => boolean | void;
}) {
  const close = useSheetClose();
  // 완료 기한 화면의 임시 값. 들어올 때 현재 편집 값으로 채우고, 적용하기를 눌러야 cond에 반영한다
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [month, setMonth] = useState(today);

  const openDue = () => {
    setDate(cond.dueDate);
    setTime(cond.dueDate ? cond.dueTime : null);
    setMonth(cond.dueDate ?? today);
    setView("due");
  };

  const headerClass =
    "sheet-view flex shrink-0 items-center justify-between px-5 pt-2";
  const footerClass =
    "sheet-view flex shrink-0 items-center gap-2 px-5 pb-[calc(16px+env(safe-area-inset-bottom))]";
  // 아이콘 24px·터치 44px를 유지하면서 헤더 줄 높이는 제목(30px)에 맞춘다
  const closeClass = "-my-[7px] -mr-2.5 grid h-11 w-11 place-items-center text-subtle";

  if (view === "due") {
    return (
      <>
        <div key="h-due" className={headerClass}>
          <div className="-ml-2 flex items-center">
            <button
              type="button"
              onClick={() => setView("edit")}
              aria-label="뒤로"
              className="-my-[7px] grid h-11 w-9 place-items-center text-ink"
            >
              <ChevronIcon dir="left" size={22} />
            </button>
            <h3 id={titleId} className="text-head-sm font-bold">
              완료 기한
            </h3>
          </div>
          <HeaderCloseButton onClick={close} className={closeClass} />
        </div>
        <SheetBody resetKey={view}>
          <div key="b-due" className="sheet-view px-5 pb-5 pt-3">
            <DueCalendar
              date={date}
              onSelect={setDate}
              month={month}
              onMonth={setMonth}
              today={today}
            />
            <DueTimeField
              time={time}
              onChange={setTime}
              disabled={!date}
              className="mt-3 border-t border-line pt-2"
            />
          </div>
        </SheetBody>
        <div key="f-due" className={footerClass}>
          <Button
            variant="tertiary"
            size="large"
            iconLeft={<ResetIcon />}
            disabled={date === null && time === null}
            onClick={() => {
              setDate(null);
              setTime(null);
            }}
            className="w-[113px] shrink-0 px-5!"
          >
            초기화
          </Button>
          <Button
            size="large"
            onClick={() => {
              onCond({
                ...cond,
                dueMode: "custom",
                dueDate: date,
                dueTime: date ? time : null,
              });
              setView("edit");
            }}
            className="flex-1"
          >
            적용하기
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div key="h-edit" className={headerClass}>
        <h3 id={titleId} className="text-head-sm font-bold">
          {title}
        </h3>
        <HeaderCloseButton onClick={close} className={closeClass} />
      </div>
      <SheetBody resetKey={view}>
        <div
          key="b-edit"
          className="sheet-view flex flex-col gap-4 p-5"
        >
          {top}
          <div className="h-px shrink-0 bg-line" />
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h4 className="text-body-lg font-semibold">
                추천 조건 <span className="text-body-md font-normal text-subtle">(선택)</span>
              </h4>
              <p className="flex items-start gap-2 rounded-xl bg-chip px-4 py-3 text-body-md font-medium text-secondary">
                <AssetIcon name="icon_ai_sparkle" size={20} />
                <span>조건을 구체적으로 설정하면 내 상황에 더 잘 맞는 우선순위를 추천받을 수 있어요.</span>
              </p>
            </div>
            <ConditionFields
              value={cond}
              onChange={onCond}
              today={today}
              onOpenDue={openDue}
            />
          </div>
          {bottom}
          {error && (
            <p role="alert" className="text-caption-sm text-danger-ink">
              {error}
            </p>
          )}
        </div>
      </SheetBody>
      <div key="f-edit" className={footerClass}>
        <Button variant="tertiary" size="large" iconLeft={secondary?.icon} onClick={secondary ? secondary.onClick : close} className="w-[113px] shrink-0 px-5!">
          {secondary ? secondary.label : "취소"}
        </Button>
        <Button
          size="large"
          disabled={confirmDisabled}
          onClick={() => {
            if (onConfirm() !== false) close();
          }}
          className="flex-1"
        >
          {confirmLabel}
        </Button>
      </div>
    </>
  );
}
