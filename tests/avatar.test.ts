import { describe, expect, it } from "vitest";
import { avatarUrlFrom, DEFAULT_AVATAR_SRC } from "@/lib/account/avatar";

describe("프로필 사진 주소", () => {
  const G = "https://lh3.googleusercontent.com/a/abc=s96-c";
  it("avatar_url을 먼저, 없으면 picture를 쓴다", () => {
    expect(avatarUrlFrom({ avatar_url: G, picture: "https://x.test/p.png" })).toBe(G);
    expect(avatarUrlFrom({ picture: G })).toBe(G);
  });
  it("avatar_url이 유효하지 않으면 picture로 넘어간다", () => {
    expect(avatarUrlFrom({ avatar_url: "not a url", picture: G })).toBe(G);
    expect(avatarUrlFrom({ avatar_url: "", picture: G })).toBe(G);
  });
  it("없거나 유효하지 않으면 null(기본 아이콘)", () => {
    expect(avatarUrlFrom(undefined)).toBeNull();
    expect(avatarUrlFrom({})).toBeNull();
    expect(avatarUrlFrom({ avatar_url: 123, picture: null })).toBeNull();
    expect(avatarUrlFrom({ avatar_url: "http://insecure.test/a.png" })).toBeNull();
    expect(avatarUrlFrom({ avatar_url: "javascript:alert(1)" })).toBeNull();
    expect(avatarUrlFrom({ avatar_url: "data:image/png;base64,AAAA" })).toBeNull();
  });
  it("기본 아이콘 경로는 한 곳에서 관리한다", () => {
    expect(DEFAULT_AVATAR_SRC).toBe("/icons/icon_avatar_user.svg");
  });
});
