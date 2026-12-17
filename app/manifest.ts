import type { MetadataRoute } from "next";

/** 홈 화면에 추가(iOS 16.4+ 웹 푸시의 전제)와 설치용 매니페스트. 서비스명·도메인·시작 주소는 기존 그대로 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "일갈피",
    short_name: "일갈피",
    description: "마감과 중요도, 이날 쓸 수 있는 시간을 고려해 지금 가장 필요한 일부터 추천하는 우선순위 플래너",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "ko",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
