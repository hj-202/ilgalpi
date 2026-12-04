import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import "./globals.css";

/** Pretendard Variable(한글 KS X 1001 서브셋, 자체 호스팅). Regular 400 ~ Bold 700을 하나의 파일로 쓴다 */
const pretendard = localFont({
  src: "./fonts/PretendardVariable.subset.woff2",
  weight: "45 920",
  display: "swap",
  variable: "--font-pretendard",
});

export const metadata: Metadata = {
  title: "일갈피 · 복잡한 하루 속, 지금 해야 할 일부터",
  description:
    "마감과 중요도, 이날 쓸 수 있는 시간을 고려해 지금 가장 필요한 일부터 추천하는 우선순위 플래너",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content", themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
