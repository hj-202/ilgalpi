/*
 * 추천 결과에서 '지금 펼쳐 둔 항목' 하나를 정한다. 추천 순위·완료 여부와는 별개의 값이다.
 *  undefined = 아직 고르지 않음(최상위 미완료 항목), null = 사용자가 접어 둠, 문자열 = 그 작업
 */
export type ActiveChoice = string | null | undefined;

export function resolveActive(choice: ActiveChoice, incompleteIdsByRank: readonly string[]): { activeId: string | null; choice: ActiveChoice } {
  // 모두 완료하면 선택을 비운다. 다시 완료를 취소하면 그 항목이 활성화된다
  if (incompleteIdsByRank.length === 0) return { activeId: null, choice: undefined };
  if (choice === null) return { activeId: null, choice: null };
  // 고른 항목이 아직 미완료면 유지하고, 완료·삭제됐으면 남은 최상위 항목으로 옮긴다
  const activeId = choice !== undefined && incompleteIdsByRank.includes(choice) ? choice : incompleteIdsByRank[0];
  return { activeId, choice: activeId };
}
