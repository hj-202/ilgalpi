import type { RecommendErrorCode, RecommendRequest, RecommendResponse } from "../types";

export type ExecuteResult =
  | { ok: true; request: RecommendRequest; data: Extract<RecommendResponse, { ok: true }> }
  | { ok: false; code: RecommendErrorCode; source?: FailureSource };

/** 실패가 어디서 났는지(분석용). server=서버가 오류 코드를 돌려줌(AI 오류 포함), client_timeout=화면 대기 한도 초과, bad_response=응답 해석 실패, network=전송 실패 */
export type FailureSource = "server" | "client_timeout" | "bad_response" | "network";

/**
 * 추천 요청 1건을 만들고 보낸다. 어떤 단계에서 예외가 나도 던지지 않고 오류 코드로 돌려준다.
 * - 요청 생성 실패(build 예외) → INVALID_REQUEST (조건 기반 추천으로 대신하지 않는 입력 오류로 취급)
 * - 전송 단계의 TimeoutError → AI_TIMEOUT, 그 밖의 예외(네트워크·응답 파싱) → NETWORK_ERROR
 * 호출한 쪽은 결과와 관계없이 로딩 상태를 풀고 Recommendation Completed를 1번 기록한다.
 */
export async function executeRecommend(
  build: () => RecommendRequest,
  send: (request: RecommendRequest) => Promise<RecommendResponse>,
): Promise<ExecuteResult> {
  let request: RecommendRequest;
  try {
    request = build();
  } catch {
    return { ok: false, code: "INVALID_REQUEST" };
  }
  try {
    const data = await send(request);
    return data.ok ? { ok: true, request, data } : { ok: false, code: data.error.code, source: "server" };
  } catch (err) {
    const name = (err as Error)?.name;
    // 오류 코드는 기존 분석과 이어지도록 그대로 두고, 구분은 source로 한다
    if (name === "TimeoutError") return { ok: false, code: "AI_TIMEOUT", source: "client_timeout" };
    return { ok: false, code: "NETWORK_ERROR", source: name === "SyntaxError" ? "bad_response" : "network" };
  }
}
