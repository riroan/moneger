export interface AiSection {
  title: string;
  body: string;
}

/** '1. 한 줄 요약' 또는 '1. 한 줄 요약: 본문'. 문장으로 끝나면 제목이 아니다 */
const HEADING = /^\d{1,2}\.\s*([^:：.]{2,24}?)\s*(?:[:：]\s*(.+))?$/;

/** 저장된 AI 글을 제목과 본문으로 나눈다. 모델이 형식을 지키지 않아 나눌 수 없으면 빈 목록 — 화면은 글을 그대로 보인다 */
export function aiSections(text: string): AiSection[] {
  const sections: AiSection[] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const heading = HEADING.exec(line);
    if (heading) sections.push({ title: heading[1], body: heading[2] ?? '' });
    else if (sections.length === 0) return [];
    else {
      const last = sections[sections.length - 1];
      last.body = last.body ? `${last.body} ${line}` : line;
    }
  }
  return sections.length > 1 && sections.every((section) => section.body) ? sections : [];
}
