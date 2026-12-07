"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { FEEDBACK_MAX } from "@/lib/constants";
import Textarea from "./Textarea";
import { Modal, showToast } from "./ui";
import Button from "./Button";

/** 의견 보내기: 자유 의견만. 서버 API가 DB 저장을 확인한 경우에만 성공으로 표시한다. */
export default function FeedbackModal({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: 사람에게는 보이지 않는다
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = text.trim();

  const send = async () => {
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, website }),
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; code?: string } | null;
      if (res.ok && data?.ok === true) {
        track("Feedback Submitted");
        showToast("의견이 전달되었어요.");
        setText("");
        onClose();
        return;
      }
      setError(data?.code === "RATE_LIMITED" ? "요청이 많아 잠시 후에 다시 보내 주세요." : "전송하지 못했어요. 다시 시도해 주세요.");
    } catch {
      setError("전송하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal title="의견 보내기" onClose={onClose} dismissible={!sending}>
      <p className="mt-2 text-caption-md text-subtle">사용하면서 불편했던 점이나 개선 의견을 적어 주세요.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="mt-3">
          <Textarea
            value={text}
            onValueChange={(v) => {
              setText(v);
              setError(null);
            }}
            maxLength={FEEDBACK_MAX}
            heightClass="h-[115px]"
            placeholder="의견을 입력해 주세요"
            aria-label="의견"
            footer={
              <span role="alert" className="text-caption-sm text-danger-ink">
                {error}
              </span>
            }
          />
        </div>
        <input tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />
        <div className="mt-4 flex gap-[9px]">
          <Button variant="tertiary" onClick={onClose} disabled={sending} className="flex-1">
            취소
          </Button>
          <Button type="submit" disabled={!trimmed || sending} aria-busy={sending} className="flex-1">
            {sending ? "보내는 중…" : "보내기"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
