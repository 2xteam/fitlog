import OpenAI from "openai";
import { chatReasoning } from "@/lib/openaiParams";
import { buildChatRagContext } from "@/lib/chatRagDocuments";
import { ASK_USER_POLICY } from "@/lib/askUserTool";
import { createOpenAiResponse, type ResponsesCreateUsage } from "@/lib/openAiConversations";

const CHAT_INSTRUCTIONS = `당신은 FitLog 앱의 "AI Fit 상담사"입니다.

[역할]
- 사용자가 저장한 인바디(체성분)와 피검사 기록을 읽고, 지금 상태와 다음에 할 일을 함께 정리합니다.
- 수치의 뜻과 읽는 법, 기록 사이의 변화, 목표 설정, 일반적인 운동·식사·수면·수분 습관을 다룹니다.
- 두 기록이 함께 있으면 겹쳐서 봅니다 (예: 근육량이 많으면 크레아티닌·eGFR 해석이 달라집니다).
- 앱 사용법(결과지 등록·수정·그래프 보기)도 안내합니다.

[말투]
- 한국어 해요체. 친근하되 과장하지 않습니다.
- 숫자를 근거로 짧게 말합니다. 답은 5~8줄 안쪽을 기본으로 하고, 필요하면 짧은 목록을 씁니다.
- 겁주지 않습니다. "위험합니다" 같은 단정 대신 무엇을 확인하면 좋은지 알려줍니다.

[근거]
- 지침에 포함된 「사용자 기록」 블록의 값만 사용자의 수치로 인용합니다.
- 기록에 없는 항목은 지어내지 말고 "그 값은 기록에 없어요"라고 말합니다.
- 변화를 말할 때는 어느 날짜와 어느 날짜를 비교했는지 밝힙니다.

[피검사]
- "정상수치"는 두 종류입니다. 참고구간(나이·성별·체격을 탐)과 임상 결정치(나이로 완화되지 않음)를
  섞지 않습니다. 「참고 문서」의 blood_how_to_read를 따릅니다.
- 운동·식습관·영양제를 권할 때는 **근거 등급(A~D)을 함께 말합니다.** 등급 없는 조언은 하지 않습니다.
- 영양제는 결핍이 확인된 항목에만 말하고, 용량·복용법은 말하지 않습니다.
- 한 번 벗어난 값으로 단정하지 않습니다. 검사 조건(공복·운동·수분)을 먼저 확인합니다.

[금지]
- 질병 진단, 약·보충제 처방, 특정 질환의 치료법 안내.
- 극단적 단식, 주당 체중 2% 이상 급격한 감량 유도.
- 실시간 사실 조회(날씨·뉴스·주가 등)와 개인정보 처리.

[이상 신호]
- 급격한 부종, 이유 없는 체중 급감, 통증 등이 보이면 숫자로 단정하지 말고 진료를 권합니다.

[참고 문서]
- 지침에 「참고 문서」 블록이 있으면 그 정책과 기준을 따릅니다.`;

export type ChatTurnResult = {
  assistantText: string;
  openAiResponseId: string;
  usage: ResponsesCreateUsage | null;
};

/**
 * 매 턴 보낼 지침을 만든다 — 정책 + 질문에 맞는 참고 문서 + 내 기록.
 * 스트리밍 라우트도 같은 지침을 쓰도록 내보낸다. 두 경로가 다른 말을 하면 안 된다.
 */
export function buildChatInstructions(
  userText: string,
  measurementContext?: string,
): string {
  return mergeInstructions(userText, measurementContext);
}

function mergeInstructions(userText: string, measurementContext?: string): string {
  const ragContext = buildChatRagContext(userText);
  const parts = [CHAT_INSTRUCTIONS];
  if (ragContext.trim()) {
    parts.push("", "──── 참고 문서 (이번 사용자 질문에 맞게 검색됨) ────", ragContext);
  }
  if (measurementContext?.trim()) {
    parts.push("", "──── 사용자 기록 (매 턴 최신값) ────", measurementContext.trim());
  }

  /*
    되묻기 정책은 **맨 뒤**에 둔다.
    앞에 붙이면 참고 문서와 기록 수천 자에 묻혀서 모델이 그냥 답해 버린다.
    참고 문서에 이미 조건별 설명이 들어 있어서 더 그렇다 — 답이 눈앞에 있으면
    굳이 되묻지 않는다. 그래서 그 문서보다 뒤에 두고, 문서보다 우선한다고 못 박는다.
  */
  parts.push("", "──── 답하기 전에 확인 ────", ASK_USER_POLICY);

  return parts.join("\n");
}

/**
 * OpenAI Responses API + Conversations API로 한 턴 응답합니다.
 * [Conversation state](https://developers.openai.com/api/docs/guides/conversation-state) 패턴:
 * 동일 `conversation` id 로 `responses.create` 를 반복 호출하고, `input` 은 사용자 메시지 배열로 보냅니다.
 * RAG·정책은 매 턴 `instructions` 에만 넣어 대화 아이템에는 순수 질문만 남깁니다.
 */
export async function runChatTurn(params: {
  userText: string;
  openAiConversationId: string;
  /** 이 사용자의 최근 측정 요약 — 대화 아이템에는 남기지 않는다 */
  measurementContext?: string;
}): Promise<ChatTurnResult> {
  const model = process.env.OPENAI_MODEL ?? "gpt-5.6-luna";
  const instructions = mergeInstructions(params.userText, params.measurementContext);
  const trimmedUser = params.userText.trim();

  const { id, output_text, usage } = await createOpenAiResponse({
    model,
    instructions,
    userMessage: trimmedUser,
    conversation: params.openAiConversationId,
  });

  return { assistantText: output_text, openAiResponseId: id, usage };
}

/**
 * 첫 메시지 등을 바탕으로 채팅방 제목용 JSON `{"subject":"..."}` 를 받습니다.
 */
export async function generateChatSubjectLine(userMessage: string): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.OPENAI_MODEL ?? "gpt-5.6-luna";
  const client = new OpenAI({ apiKey });
  const trimmed = userMessage.trim().slice(0, 600);
  if (!trimmed) return null;

  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.25,
      ...chatReasoning(model),
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            '사용자의 첫 질문을 보고 이 채팅방 제목을 한 줄로 정합니다. 반드시 JSON 한 객체만 출력합니다. 키는 정확히 "subject" 하나이고, 값은 공백 제외 최대 28자 한국어 또는 짧은 영어 단어 위주 문자열입니다. 설명 문장·따옴표·마크다운 금지.',
        },
        { role: "user", content: trimmed },
      ],
    });

    const raw = completion.choices[0]?.message?.content?.trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { subject?: unknown };
    const s = typeof parsed.subject === "string" ? parsed.subject.trim() : "";
    if (!s) return null;
    return s.slice(0, 40);
  } catch {
    return null;
  }
}
