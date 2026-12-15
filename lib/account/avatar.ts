/** 기본 프로필 아이콘. 일갈피 브랜드 캐릭터로 바꿀 때는 이 경로(와 파일)만 교체한다 */
export const DEFAULT_AVATAR_SRC = "/icons/icon_avatar_user.svg";
export const DEFAULT_AVATAR_SIZE = { width: 23.7333, height: 24.7293 } as const;

/**
 * 인증 정보(user_metadata)의 프로필 사진 주소. `avatar_url`을 먼저, 없으면 `picture`를 쓴다.
 * 유효한 https 주소만 허용하고 그 밖의 값은 null(기본 아이콘). 구글 기본 이미지와 직접 올린 사진은 구분하지 않는다.
 */
export function avatarUrlFrom(meta: Record<string, unknown> | null | undefined): string | null {
  for (const key of ["avatar_url", "picture"]) {
    const v = meta?.[key];
    if (typeof v !== "string") continue;
    try {
      const u = new URL(v.trim());
      if (u.protocol === "https:" && u.hostname) return u.toString();
    } catch {
      /* 다음 후보 */
    }
  }
  return null;
}
