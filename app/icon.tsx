import { ImageResponse } from "next/og";
import IconArt from "./icon-art";

/*
 * 아이콘 주소의 해시(`?…`)는 이 파일 내용으로만 정해진다. icon-art.tsx의 도형·색만 바꾸면 주소가 그대로라
 * 브라우저가 이전 아이콘을 계속 보여주므로, 그때는 아래 버전을 함께 올린다.
 * 아이콘 버전: 3 (Emerald)
 */

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<IconArt size={512} radius={112} />, size);
}
