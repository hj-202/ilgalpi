/**
 * '추가 상황'이 추천에 반영됐을 때 종합 안내에 붙일 한 문장.
 * AI가 같은 응답에서 설명한 문장(contextNote)을 쓰고, 없으면 결과에서 확인되는 근거가 있을 때만 만든다.
 */
import { quote, withParticle } from "./sanitize";
import type { Dependency } from "./plan";

/** 여러 할 일에 흔히 붙는 말. 이것만 겹치면 추가 상황이 그 할 일을 가리킨다고 보지 않는다 */
const GENERIC = new Set(["작성", "정리", "준비", "검토", "확인", "하기", "관련", "자료", "작업", "업무", "오늘", "내일"]);

/** 추가 상황이 가리키는 할 일의 ID. 제목 전체나, 그 제목에만 있는 낱말이 적혀 있어야 한다 */
function mentioned(userContext: string, tasks: Array<{ id: string; title: string }>): Set<string> {
  const compact = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const context = compact(userContext);
  // "정리하기"는 "정리"로 본다
  const words: string[][] = tasks.map((t) => (t.title.toLowerCase().match(/[가-힣a-z0-9]{2,}/g) ?? []).map((w) => w.replace(/(?<=..)하기$/, "")));
  return new Set(
    tasks
      .filter((t, i) => {
        if (context.includes(compact(t.title).replace(/(?<=..)하기$/, ""))) return true;
        const own = words[i].filter((w) => !words.some((other, j) => j !== i && other.includes(w)));
        const hits = words[i].filter((w) => context.includes(w));
        return hits.some((w) => own.includes(w) && !GENERIC.has(w)) || (hits.length >= 2 && hits.some((w) => own.includes(w)));
      })
      .map((t) => t.id),
  );
}

export function evidenceNote(input: {
  userContext: string;
  tasks: Array<{ id: string; title: string }>;
  dependencies: Dependency[];
  /** 최종 추천 순서 */
  order: string[];
}): string | null {
  const named = mentioned(input.userContext, input.tasks);
  const title = new Map(input.tasks.map((t) => [t.id, t.title]));
  const dep = input.dependencies.find(
    (d) => named.has(d.before) && named.has(d.after) && input.order.indexOf(d.before) < input.order.indexOf(d.after),
  );
  if (!dep) return null;
  const object = (id: string) => withParticle(title.get(id)!, quote(title.get(id)!), "을");
  return `추가 상황을 반영해 ${object(dep.before)} 먼저 하고 ${object(dep.after)} 이어서 하는 순서로 정리했어요.`;
}
