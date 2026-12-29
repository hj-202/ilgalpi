/*
 * 기본 추천의 작업별 이유. 순위에 실제로 영향을 준 조건만 말하고, 정렬 방식 자체는 설명하지 않는다.
 * 날짜·시각 숫자는 칩에 이미 보이므로 쓰지 않는다. 한두 문장, 100자 이내.
 */
import { REASON_MAX } from "../constants";
import { truncate } from "../format";
import type { Dependency } from "./plan";
import { deadlineRisk, TYPICAL, type Scored } from "./score";
import { josa } from "./sanitize";

const q = (title: string) => `‘${truncate(title, 20)}’`;

/** 같은 조건으로 묶이는가(마감·중요도·규모가 모두 같음) */
const sameConditions = (a: Scored, b: Scored) =>
  a.task.dueDate === b.task.dueDate && a.task.dueTime === b.task.dueTime && a.task.importance === b.task.importance && a.task.effort === b.task.effort;

function general(x: Scored, ahead: Scored[]): string[] {
  const { task, d, pressure } = x;
  const imp = task.importance;
  // 더 급한 일 뒤에 놓인 경우, 왜 뒤인지 함께 말한다
  const afterUrgent = ahead.some((a) => a.pressure !== "open");
  if (pressure === "overdue") {
    return d === 0
      ? ["오늘 마감 시간이 지났어요. 아직 처리할 수 있는지 확인하고 일정을 조정해 보세요."]
      : ["마감이 지났어요. 지금도 필요한 일인지 확인하고 일정을 다시 잡아 보세요.", "이미 마감이 지난 일이에요. 새 일정을 정해 두면 좋아요."];
  }
  if (pressure === "short") return ["마감까지 남은 시간보다 예상 소요시간이 길어요. 꼭 필요한 부분부터 하거나 일정을 조정해 보세요."];
  if (x.mayOverrun) {
    const lead = imp === "high" ? "중요한 일의 마감이 가까워요." : "마감이 가까워요.";
    return [`${lead} 예상보다 길어지면 넘길 수 있으니 ${ahead.length ? "앞의 일에 이어 바로" : "지금 바로"} 시작해 보세요.`];
  }
  if (pressure === "imminent") {
    const lead = imp === "high" ? "중요한 일인데 " : imp === "medium" ? "중요도는 보통이지만 " : "";
    const action = ahead.length ? "앞의 일에 이어 바로 챙겨 보세요." : "다른 일보다 먼저 처리해 보세요.";
    return [`${lead}마감까지 남은 시간이 아주 짧아요. ${action}`];
  }
  if (pressure === "soon") {
    if (ahead.length) return ["마감이 다가오고 있어요. 앞의 일에 이어 바로 시작해 보세요."];
    return imp === "high"
      ? ["중요한 일의 마감이 다가오고 있어요. 여유가 더 줄기 전에 시작해 보세요."]
      : ["마감이 다가오고 있어요. 시간이 남아 있을 때 먼저 끝내 보세요."];
  }
  // 맨 앞 작업에는 '다른 일 뒤에'라는 말을 쓰지 않는다
  if (!ahead.length) return [top(x)];
  if (d === 0) {
    if (imp === "high") {
      return afterUrgent
        ? ["급한 마감을 챙긴 뒤 바로 이어갈 중요한 작업이에요. 오늘까지예요.", "중요도가 높고 오늘이 마감이라 따로 시간을 잡아 두는 게 좋아요.", "오늘 안에 끝내야 하는 중요한 작업이에요."]
        : ["오늘까지 끝내야 하는 중요한 작업이에요.", "중요도가 높고 오늘이 마감이라 오늘 안에 꼭 시간을 확보해 보세요.", "오늘을 넘기기 어려운 핵심 작업이니 집중할 시간을 잡아 보세요."];
    }
    if (imp === "low") return ["오늘 마감이지만 중요도는 낮아요. 다른 일을 먼저 챙긴 뒤 처리해 보세요."];
    return ["오늘까지 끝내야 하는 작업이에요. 다른 일 사이에 시간을 잡아 보세요.", "오늘이 마감이라 하루가 끝나기 전에 챙겨야 해요."];
  }
  if (d === 1) {
    if (imp === "high") return ["내일까지 끝내야 하는 중요한 작업이에요.", "마감이 내일인 중요한 일이라 오늘 진척을 내 두면 좋아요."];
    return ["내일까지 끝내야 해요. 오늘 마감인 일을 챙긴 뒤 이어 보세요.", "마감이 내일이라 오늘 조금이라도 시작해 두면 좋아요."];
  }
  if (d !== null && d <= 7) {
    const span = d <= 3 ? "며칠 안에" : "일주일 안에";
    if (imp === "high") return [`${span} 끝내야 하는 중요한 작업이에요.`, `중요도가 높은 일이라 ${span} 마칠 수 있게 챙겨 두면 좋아요.`];
    if (imp === "low") return [`${span} 끝내면 되고 중요도는 낮아요. 급한 일을 마친 뒤 해도 괜찮아요.`];
    return [`${span} 끝내면 돼요. 더 급한 일을 처리한 뒤 진행해 보세요.`, `마감은 ${d <= 3 ? "며칠" : "일주일"} 안이라 남는 시간에 진척을 내 두면 좋아요.`];
  }
  if (d !== null) {
    if (imp === "high") return ["마감은 여유 있지만 중요도가 높아, 급한 일 다음에 챙기면 좋아요."];
    return ["마감까지 여유가 있어요. 급한 일을 먼저 처리한 뒤 해도 괜찮아요.", "아직 시간이 넉넉한 일이라 남는 시간에 이어서 해 보세요."];
  }
  if (imp === "high") return ["정해진 마감은 없지만 중요도가 높아, 급한 일 다음에 시간을 잡아 보세요.", "마감이 없어도 중요한 일이라 미루지 않게 챙겨 보세요."];
  if (imp === "low") return ["마감이 없고 중요도도 낮아요. 다른 일을 마친 뒤 여유가 있을 때 해 보세요.", "급하지 않은 일이라 시간이 남으면 진행해도 충분해요."];
  return ["정해진 마감이 없어요. 급한 일을 마친 뒤 이어서 해도 괜찮아요.", "마감이 없는 일이라 여유 있을 때 진행해 보세요."];
}

/** 이 작업의 설명 후보. 앞의 것부터 쓰고, 이미 쓴 문장이면 다음 것을 쓴다 */
function basis(x: Scored, ahead: Scored[], behind: Scored[]): string[] {
  const { task, d, pressure } = x;
  const imp = task.importance;
  const rest = general(x, ahead);
  if (pressure !== "open") return rest;
  // 마감 순서와 순위가 엇갈리면, 왜 그렇게 놓였는지(중요도)를 말한다
  const level = { high: 2, medium: 1, low: 0 };
  const later = (o: Scored) => o.d === null || o.d > 0;
  if (d === 0 && ahead.some((a) => later(a) && level[a.task.importance] > level[imp])) {
    const name = imp === "medium" ? "보통" : "낮음";
    return [`오늘 마감이지만 중요도가 ${name}이라, 중요도가 더 높은 일 다음에 뒀어요.`, `오늘까지지만 중요도가 ${name}이라 순서는 뒤예요.`, ...rest];
  }
  if (d === 1 && imp === "high" && behind.some((b) => b.d === 0 && level[b.task.importance] < level[imp])) {
    return ["마감은 내일이지만 중요도가 높아, 중요도가 더 낮은 오늘 마감 일보다 앞에 뒀어요.", ...rest];
  }
  return rest;
}

/** 급하게 몰린 마감이 없는 1순위 작업 */
function top({ task, d }: Scored): string {
  const high = task.importance === "high";
  if (d === 0) return high ? "오늘까지 끝내야 하는 중요한 작업이에요." : "오늘까지 끝내야 하는 작업이에요. 먼저 시작해 보세요.";
  if (d === 1) return high ? "내일까지 끝내야 하는 중요한 작업이에요." : "내일까지 끝내야 해요. 먼저 시작해 두면 좋아요.";
  if (d !== null && d <= 7) {
    const span = d <= 3 ? "며칠 안에" : "일주일 안에";
    return high ? `${span} 끝내야 하는 중요한 작업이에요.` : `${span} 끝내면 돼요. 지금 시작해 두면 여유가 생겨요.`;
  }
  if (d !== null) return high ? "마감은 여유 있지만 중요도가 높아 먼저 시작해 두면 좋아요." : "아직 마감에 여유가 있어요. 이 작업부터 차근히 시작해 보세요.";
  return high ? "정해진 마감은 없지만 중요도가 높아 먼저 시간을 잡아 보세요." : "급하게 닥친 마감이 없어요. 이 작업부터 시작해 보세요.";
}

/** 관계가 있는 작업의 설명. 제목으로 추정한 관계이므로 단정하지 않는다 */
function relation(x: Scored, deps: Dependency[], byId: Map<string, Scored>): string | null {
  const next = deps.find((d) => d.before === x.task.id);
  if (next) {
    const after = byId.get(next.after)!;
    const lead = `${q(after.task.title)}에 앞서 준비해 두어야 할 작업으로 보여요.`;
    if (after.pressure !== "open") return `${lead} 뒤 작업의 마감이 급해 먼저 시작해 보세요.`;
    if (after.d === 0) return `${lead} 뒤 작업이 오늘 마감이에요.`;
    return lead;
  }
  const prev = deps.find((d) => d.after === x.task.id);
  if (!prev) return null;
  const title = q(byId.get(prev.before)!.task.title);
  const lead = `${title}${josa(title, "을", "를")} 마친 뒤 이어서 진행하면 효율적이에요.`;
  if (x.pressure === "overdue") return `${lead} 마감이 지나 일정도 확인해 보세요.`;
  if (x.pressure === "short") return `${lead} 남은 시간이 부족할 수 있어요.`;
  if (x.d === 0) return `${lead} 오늘 마감이에요.`;
  return lead;
}

export function explainAll(ordered: Scored[], deps: Dependency[], availableMinutes: number, isToday: boolean): string[] {
  const byId = new Map(ordered.map((s) => [s.task.id, s]));
  const used = new Set<string>();
  const day = isToday ? "오늘" : "이날";
  let planned = 0; // 이 작업 앞까지의 예상 시간
  // 시간 부족 안내는 종류(조정/미루기)마다 처음 해당하는 카드에만 붙인다. 같은 말이 카드마다 반복되지 않게 한다
  const noted = { adjust: false, defer: false };

  const risk = deadlineRisk(ordered, deps);
  // 시간이 모자란 일 때문에 놓칠 수 있는 작업에는 '앞의 일에 이어' 대신 순서를 바꿀 수 있음을 말한다
  const atRisk = risk?.blocker.pressure === "short" && risk.alone ? risk.target : null;

  return ordered.map((x, i) => {
    const before = planned;
    const need = x.task.effort ? TYPICAL[x.task.effort] : 0;
    planned += need;
    const related = relation(x, deps, byId);
    const candidates = basis(x, ordered.slice(0, i), ordered.slice(i + 1));
    let text = related ?? candidates.find((c) => !used.has(c)) ?? candidates[candidates.length - 1];
    if (x === atRisk) return "마감이 가까워요. 앞의 일을 먼저 하면 놓칠 수 있으니 이 일부터 끝내는 것도 방법이에요.";
    used.add(text);
    if (related) return text;

    const extras: string[] = [];
    const big = x.task.effort === "long";
    const split = big && availableMinutes < TYPICAL.long;
    if (big && x.d !== null && x.d >= 1 && x.d <= 3) extras.push(split ? `규모가 커서 먼저 시작해 ${day} 가용시간만큼 나눠 진행해 보세요.` : "규모가 커서 먼저 시작해 부담을 나눠보세요.");
    else if (split) extras.push(`${day} 가용시간보다 길 수 있어 나눠서 진행해 보세요.`);
    else if (need > 0 && before > 0 && before + need > availableMinutes && x.pressure === "open") {
      // 가용 시간을 넘는 자리: 오늘까지인 일은 미루라고 하지 않고, 마감이 내일인 일도 옮기라고 하지 않는다
      if (x.d === 0 && !noted.adjust) {
        extras.push(`${day} 시간이 모자랄 수 있으니 범위를 줄일 수 있는지 살펴보세요.`);
        noted.adjust = true;
      } else if ((x.d === null || x.d >= 2) && !noted.defer) {
        extras.push(`${day} 시간이 부족하면 다른 날에 해도 괜찮아요.`);
        noted.defer = true;
      }
    }
    const twin = ordered.find((o, j) => j !== i && sameConditions(o, x) && !deps.some((d) => d.before === o.task.id || d.after === o.task.id));
    if (twin) {
      const name = `‘${truncate(twin.task.title, 18)}’`;
      const with_ = `${name}${josa(name, "과", "와")}`;
      extras.push(ordered.indexOf(twin) > i ? `${with_} 조건이 같아 이어서 하면 좋아요.` : `${with_} 순서를 바꿔 해도 괜찮아요.`);
    }

    // 두 문장을 넘기지 않는다. 덧붙일 근거가 있으면 일반적인 둘째 문장 대신 쓰고, 급한 상황의 행동 안내는 남긴다
    if (extras.length && text.split(/(?<=[.])\s/).length > 1) {
      if (x.pressure !== "open") return text;
      text = text.split(/(?<=[.])\s/)[0];
    }
    const extra = extras.find((e) => text.length + e.length + 1 <= REASON_MAX.task && !used.has(e));
    if (extra) used.add(extra);
    return extra ? `${text} ${extra}` : text;
  });
}
