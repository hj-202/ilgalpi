/*
 * 시간대 계산. 마감 날짜·시간("YYYY-MM-DD", "HH:mm")은 시간대 정보 없이 저장되므로
 * 사용자별 IANA 시간대(기본 Asia/Seoul)로 해석해 절대 시각으로 바꾼다.
 */

export const DEFAULT_TZ = "Asia/Seoul";

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    cache.set(tz, f);
  }
  return f;
}

function parts(ms: number, tz: string) {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute };
}

/** 그 순간 해당 시간대의 날짜("YYYY-MM-DD")와 자정부터의 분 */
export function localParts(date: Date, tz: string): { date: string; minutes: number } {
  const p = parts(date.getTime(), tz);
  const two = (n: number) => String(n).padStart(2, "0");
  return { date: `${p.y}-${two(p.mo)}-${two(p.d)}`, minutes: p.h * 60 + p.mi };
}

/** 해당 시간대의 로컬 날짜·시각("YYYY-MM-DD", "HH:mm")을 절대 시각으로. 존재하지 않는 시각(DST)은 뒤로 밀린다 */
export function zonedToUtc(ymd: string, hm: string, tz: string): Date {
  const [y, mo, d] = ymd.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (ms: number) => {
    const p = parts(ms, tz);
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - ms;
  };
  let ms = asUtc - offsetAt(asUtc);
  ms = asUtc - offsetAt(ms);
  return new Date(ms);
}
