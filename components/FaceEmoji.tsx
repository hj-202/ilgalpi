import Image from "next/image";
import type { FaceLevel } from "@/lib/recordFeedback";

const LABEL = ["아쉬운 표정", "작은 실천", "미소", "볼터치 미소", "활짝 웃는 표정"] as const;

/** Figma 5단계 표정(emoji_00~04) 원본 SVG. 크기만 지정하며 비율을 바꾸지 않는다 */
export default function FaceEmoji({ level, size, className = "" }: { level: FaceLevel; size: number; className?: string }) {
  return <Image src={`/icons/emoji/emoji_0${level}.svg`} width={size} height={size} alt="" aria-hidden title={LABEL[level]} unoptimized className={`shrink-0 ${className}`} />;
}
