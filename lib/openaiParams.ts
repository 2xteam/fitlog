/**
 * 새 모델(gpt-5.4 이후 · gpt-6 계열)은 생각 깊이를 none 으로 줘야 temperature 와 도구 호출을 받는다
 * (2026-12-15 실측 — 안 주면 400). 이 값을 모르는 옛 모델에는 넣지 않는다 —
 * 환경 변수나 설정에 옛 모델이 남아 있어도 깨지지 않게 모델 이름을 보고 정한다.
 */
const takesNoneEffort = (model: string) => /^gpt-(5\.[4-9]|[6-9])/.test(model);

/** Chat Completions 에 펼쳐 넣는다 */
export const chatReasoning = (model: string): { reasoning_effort?: "none" } =>
  takesNoneEffort(model) ? { reasoning_effort: "none" } : {};

/** Responses API 에 펼쳐 넣는다 */
export const responsesReasoning = (model: string): { reasoning?: { effort: "none" } } =>
  takesNoneEffort(model) ? { reasoning: { effort: "none" } } : {};
