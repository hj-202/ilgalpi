/**
 * AI가 쓴 문장(추천 사유·안내)에 섞인 짧은 ID, 입력 필드명, 시스템 용어를 사용자용 말로 바꾼다.
 * 사용자가 직접 입력한 할 일 제목·프로젝트 이름·추가 상황은 인용된 그대로 둔다.
 */
import type { RecommendationResult } from "../types";
import type { Dependency } from "./plan";

export interface SanitizeContext {
  /** AI에 보낸 짧은 ID(t1, p1)와 제목 */
  tasks: Array<{ id: string; title: string }>;
  projects: Array<{ id: string; name: string }>;
  userContext?: string | null;
  dependencies: Dependency[];
}

const FIELD_WORDS: Record<string, string> = {
  usercontext: "추가 상황",
  dependencies: "선후 관계",
  dependency: "선후 관계",
  availableminutes: "작업 가능 시간",
  daysuntildue: "마감까지 남은 날",
  minutesuntildue: "마감까지 남은 시간",
  duedate: "마감일",
  duetime: "마감 시각",
  plandate: "계획한 날",
  currentdate: "오늘",
  currenttime: "현재 시각",
  timezone: "시간대",
  importance: "중요도",
  effort: "작업 규모",
  taskrankings: "할 일 순서",
  projectrankings: "프로젝트 순서",
  taskid: "할 일",
  projectid: "프로젝트",
  rank: "순위",
  reason: "추천 사유",
  warnings: "안내",
  title: "제목",
  high: "높음",
  medium: "보통",
  low: "낮음",
};

/** 낱말만 바꿔서는 문장이 되지 않는 표현. 남아 있으면 그 문장을 안내 문구로 바꾼다 */
const UNFIXABLE = /(?<![A-Za-z0-9_])(true|false|null|undefined|json|boolean|workloadExceedsAvailable|before|after|id|R(?:10|[1-9]))(?![A-Za-z0-9_])|시스템 ?(프롬프트|지시|규칙)|프롬프트 ?(규칙|지시)/gi;

const ID = "[tTpP]\\d{1,3}";
const HOLD = "\\u0000(\\d+)\\u0000";
const ascii = /[A-Za-z0-9_]/;

export const quote = (title: string) => `‘${title}’`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 마지막 글자의 받침: 0 없음, 1 있음, 2 ㄹ */
function batchim(word: string): 0 | 1 | 2 {
  const c = word.replace(/[\s)\]}'"’”.!?…]+$/, "").slice(-1);
  const code = c.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) return code % 28 === 0 ? 0 : code % 28 === 8 ? 2 : 1;
  if (/[178lr]/i.test(c)) return 2;
  return /[036mn]/i.test(c) ? 1 : 0;
}

/** 받침에 맞는 조사를 고른다. `으로/로`는 ㄹ 받침이면 '로' */
export function josa(word: string, withFinal: string, without: string): string {
  const b = batchim(word);
  if (withFinal === "으로") return b === 1 ? withFinal : without;
  return b === 0 ? without : withFinal;
}

/** 바꿔 넣은 말 뒤의 조사를 받침에 맞춘다 */
export function withParticle(word: string, shown: string, rest: string): string {
  const m = /^(은\(는\)|이\(가\)|을\(를\)|과\(와\)|\(으\)로|으로|은|는|이|가|을|를|과|와|로)(?=$|[^가-힣]|는|도|만|의|부터|까지|서|써)/.exec(rest);
  if (!m) return shown + rest;
  const b = batchim(word);
  const p = m[1];
  const fixed = /^(은\(는\)|은|는)$/.test(p) ? (b ? "은" : "는")
    : /^(이\(가\)|이|가)$/.test(p) ? (b ? "이" : "가")
    : /^(을\(를\)|을|를)$/.test(p) ? (b ? "을" : "를")
    : /^(과\(와\)|과|와)$/.test(p) ? (b ? "과" : "와")
    : b === 1 ? "으로" : "로";
  return shown + fixed + rest.slice(p.length);
}

function replaceWithParticle(text: string, pattern: RegExp, word: (m: RegExpExecArray) => [shown: string, last: string] | null): string {
  let out = "";
  let rest = text;
  for (let m = pattern.exec(rest); m; m = pattern.exec(rest)) {
    const next = word(m);
    const after = rest.slice(m.index + m[0].length);
    out += rest.slice(0, m.index) + (next ? next[0] : m[0]);
    rest = next ? withParticle(next[1], next[0], after).slice(next[0].length) : after;
  }
  return out + rest;
}

/** 종합 안내(summary)를 같은 기준으로 정리한다. 고칠 수 없는 문장은 뺀다 */
export function sanitizeNote(note: string, ctx: SanitizeContext): string {
  return createCleaner(ctx)(note, () => "").trim();
}

function createCleaner(ctx: SanitizeContext) {
  const names = new Map<string, string>([...ctx.tasks.map((t) => [t.id, t.title] as const), ...ctx.projects.map((p) => [p.id, p.name] as const)]);
  const userTexts = [...ctx.tasks.map((t) => t.title), ...ctx.projects.map((p) => p.name), ctx.userContext ?? ""].map((s) => s.trim()).filter(Boolean);
  // 사용자가 직접 쓴 영문 낱말(T1, JSON 등)은 AI가 일부만 인용해도 내부 용어로 보지 않는다
  const typed = new Set(userTexts.flatMap((s) => s.toLowerCase().match(/[a-z0-9_]+/g) ?? []));
  const longestFirst = [...new Set(userTexts)].sort((a, b) => b.length - a.length);

  const clean = (text: string, fallback: (sentence: string, mentioned: string[]) => string): string => {
    const held: string[] = [];
    const hold = (s: string) => `\u0000${held.push(s) - 1}\u0000`;
    let t = text;
    for (const u of longestFirst) {
      if (u.length < 2) continue;
      const left = ascii.test(u[0]) ? "(?<![A-Za-z0-9_])" : "";
      const right = ascii.test(u[u.length - 1]) ? "(?![A-Za-z0-9_])" : "";
      t = t.replace(new RegExp(left + escape(u) + right, "g"), () => hold(u));
    }

    const isId = (id: string) => !typed.has(id.toLowerCase());
    const nameOf = (id: string) => names.get(id.toLowerCase()) ?? (/^p/i.test(id) ? "다른 프로젝트" : "다른 할 일");
    const shownName = (id: string): [string, string] => {
      const name = names.get(id.toLowerCase());
      return name === undefined ? [nameOf(id), nameOf(id)] : [hold(quote(name)), name];
    };

    // "task t2", "작업 ID: t2" → "t2"
    t = t.replace(new RegExp(`(?:(?<![A-Za-z])(?:task|project)\\s*)?(?:(?<![A-Za-z])id\\s*[:=#]?\\s*)?(?<![A-Za-z0-9_])(?=${ID}(?![A-Za-z0-9_]))`, "gi"), "");
    // 제목과 함께 적은 ID는 ID만 지운다: "‘제목’(t2)", "t2(‘제목’)", "t2 ‘제목’"
    const aside = `\\s*[(\\[]\\s*(?:(?:userContext|${ID})\\s*[,/·]?\\s*)+[)\\]]`;
    t = t.replace(new RegExp(`(${HOLD}[’'"”]?|추가 상황)${aside}`, "g"), "$1");
    t = t.replace(new RegExp(`(?<![A-Za-z0-9_])${ID}\\s*[(\\[]\\s*([‘'"“]?${HOLD}[’'"”]?)\\s*[)\\]]`, "g"), "$1");
    t = t.replace(new RegExp(`(?<![A-Za-z0-9_])${ID}\\s+(?=[‘'"“]?\\u0000)`, "g"), "");

    t = replaceWithParticle(t, new RegExp(`(?<![A-Za-z0-9_])(${ID})(?![A-Za-z0-9_])`), (m) => (isId(m[1]) ? shownName(m[1]) : null));
    t = replaceWithParticle(t, /(?<![A-Za-z0-9_])([A-Za-z]+)(?![A-Za-z0-9_])/, (m) => {
      const key = m[1].toLowerCase();
      const word = Object.hasOwn(FIELD_WORDS, key) && !typed.has(key) ? FIELD_WORDS[key] : null;
      return word ? [word, word] : null;
    });
    t = t.replace(/추가 상황(?:\s*[(\[]\s*추가 상황\s*[)\]]|\s+추가 상황)+/g, "추가 상황");

    const restore = (s: string): string => s.replace(new RegExp(HOLD, "g"), (_, i) => restore(held[Number(i)]));
    const leaked = (s: string) => (s.match(UNFIXABLE) ?? []).some((w) => !typed.has(w.toLowerCase()));
    const sentences = t.split(/(?<=[.!?])\s+/).map((s) => {
      if (!leaked(s)) return restore(s);
      const mentioned = [...new Set(restore(s).match(/‘[^’]+’/g) ?? [])];
      return fallback(s, mentioned);
    });
    return [...new Set(sentences)].join(" ");
  };
  return clean;
}

export function sanitizeRecommendation(result: RecommendationResult, ctx: SanitizeContext): RecommendationResult {
  const clean = createCleaner(ctx);
  const title = new Map(ctx.tasks.map((t) => [t.id, t.title]));
  const asObject = (word: string) => withParticle(word, quote(word), "을");

  const taskFallback = (taskId: string) => () => {
    const next = ctx.dependencies.find((d) => d.before === taskId);
    if (next) return `${asObject(title.get(next.after)!)} 시작하기 전에 먼저 끝내는 게 좋아요.`;
    const prev = ctx.dependencies.find((d) => d.after === taskId);
    if (prev) return `${asObject(title.get(prev.before)!)} 마친 뒤에 이어서 해 보세요.`;
    return "다른 할 일과의 순서를 고려해 이 순위로 추천해요.";
  };

  const warningFallback = (sentence: string, mentioned: string[]) => {
    const about = mentioned.join(", ");
    if (/workload|availableMinutes|작업 가능 시간/i.test(sentence)) return "작업 가능 시간 안에 모두 끝내기 어려울 수 있어요. 앞 순서부터 챙겨보세요.";
    if (/before|after|선후|순서|먼저/i.test(sentence)) return about ? `${about}의 진행 순서를 확인해 보세요.` : "먼저 끝내야 이어서 할 수 있는 일이 있는지 확인해 보세요.";
    if (/마감|기한/.test(sentence)) return about ? `${about}의 마감을 한 번 더 확인해 보세요.` : "마감이 가까운 일이 있는지 한 번 더 확인해 보세요.";
    if (/추가 상황/.test(sentence)) return "적어 주신 추가 상황과 맞지 않는 부분이 있는지 확인해 보세요.";
    return about ? `${about}의 조건을 한 번 더 확인해 보세요.` : "시작하기 전에 할 일의 조건을 한 번 더 확인해 보세요.";
  };

  return {
    taskRankings: result.taskRankings.map((r) => ({ ...r, reason: clean(r.reason, taskFallback(r.taskId)) })),
    projectRankings: result.projectRankings.map((r) => ({ ...r, reason: clean(r.reason, () => "이 프로젝트에 속한 할 일의 순서를 고려해 추천해요.") })),
    warnings: [...new Set(result.warnings.map((w) => clean(w, warningFallback)))],
  };
}
