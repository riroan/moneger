import { errorText, GONE_ERROR, OFFLINE_ERROR, SIGNED_OUT_ERROR, SLOW_ERROR } from '../error-text';

describe('errorText', () => {
  it('우리말 이유는 그대로 보여 준다', () => {
    expect(errorText('이미 존재하는 그룹 이름입니다', '실패')).toBe('이미 존재하는 그룹 이름입니다');
    expect(errorText(new Error('잔액이 부족합니다'), '실패')).toBe('잔액이 부족합니다');
  });

  it('영어 원문과 빈 값은 fallback으로 바꾼다', () => {
    expect(errorText('Missing required fields', '실패')).toBe('실패');
    expect(errorText(new SyntaxError('Unexpected token <'), '실패')).toBe('실패');
    expect(errorText(undefined, '실패')).toBe('실패');
  });

  it('로그인이 풀렸으면 다시 로그인하라고 안내한다', () => {
    expect(errorText('Unauthorized', '내역을 추가하지 못했습니다')).toBe(SIGNED_OUT_ERROR);
  });

  it('다른 기기에서 이미 지운 것이면 그렇다고 말한다', () => {
    expect(errorText('Transaction not found', '내역을 수정하지 못했습니다')).toBe(GONE_ERROR);
    expect(errorText(new Error('not found'), '실패')).toBe(GONE_ERROR);
  });

  it('연결이 끊기면 인터넷 연결을 안내한다', () => {
    expect(errorText(new TypeError('Failed to fetch'), '실패')).toBe(OFFLINE_ERROR);
  });

  it('시간제한에 걸리면 느리다고 말한다', () => {
    expect(errorText(new DOMException('signal timed out', 'TimeoutError'), '실패')).toBe(SLOW_ERROR);
  });
});
