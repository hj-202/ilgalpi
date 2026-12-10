/**
 * AI 추천 하단 종합 안내의 분량 검증. 화면에 함께 보이는 줄 전체가 대상이다.
 * 문장 중간은 자르지 않고, 한도를 넘는 문장은 통째로 빼거나 간결한 대체 문구로 바꾼다.
 */
export const NOTE_MAX = 120;
export const NOTE_SENTENCES = 3;

/** 안내할 근거는 있었지만 분량에 맞는 문장이 하나도 없을 때 쓴다 */
export const NOTE_FALLBACK = "마감과 중요도, 걸리는 시간을 함께 보고 순서를 정했어요. 위에서부터 해 보세요.";

const sentences = (line: string) => line.trim().split(/(?<=[.!?])\s+/).filter(Boolean);

/**
 * `lines`의 순서를 유지한 채 한도 안에 드는 문장만 남긴다. `first`의 줄은 자리를 먼저 차지한다.
 * 글자 수는 공백을 포함해 줄을 이어 붙인 길이다. 같은 문장과 같은 할 일 제목을 다시 말하는 문장은 뺀다.
 */
export function fitNote(lines: string[], first: string[] = []): string[] {
  const kept = lines.map(() => [] as string[]);
  const seen = new Set<string>();
  const titles = new Set<string>();
  let length = 0;
  let count = 0;
  const order = lines.map((_, i) => i).sort((a, b) => Number(first.includes(lines[b])) - Number(first.includes(lines[a])));
  for (const i of order) {
    for (const s of sentences(lines[i])) {
      const quoted = s.match(/‘[^’]+’/g) ?? [];
      if (seen.has(s) || quoted.some((t) => titles.has(t))) continue;
      const next = length + s.length + (count ? 1 : 0);
      // 앞 문장을 건너뛰고 뒤 문장만 남기면 뜻이 어색해지므로 이 줄은 여기서 멈춘다
      if (next > NOTE_MAX || count >= NOTE_SENTENCES) break;
      kept[i].push(s);
      seen.add(s);
      quoted.forEach((t) => titles.add(t));
      length = next;
      count++;
    }
  }
  const out = kept.filter((s) => s.length).map((s) => s.join(" "));
  return out.length === 0 && lines.some((l) => l.trim()) ? [NOTE_FALLBACK] : out;
}
