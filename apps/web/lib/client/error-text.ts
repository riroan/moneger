export const OFFLINE_ERROR = '인터넷 연결을 확인해주세요';

const HANGUL = /[가-힣]/;

/**
 * 실패를 사용자에게 보일 문장으로. 서버와 브라우저의 영어 원문('Group not found', 'Failed to fetch')은
 * 보여 주지 않고 fallback으로 바꾼다. 우리말 이유('이미 존재하는 그룹 이름입니다')는 그대로 둔다.
 * error에는 응답의 error 문자열이나 catch로 잡은 값을 넘긴다.
 */
export function errorText(error: unknown, fallback: string): string {
  // fetch는 연결이 끊기면 TypeError를 던진다
  if (error instanceof TypeError) return OFFLINE_ERROR;
  const message = error instanceof Error ? error.message : error;
  return typeof message === 'string' && HANGUL.test(message) ? message : fallback;
}
