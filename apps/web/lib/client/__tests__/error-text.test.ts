import { errorText, OFFLINE_ERROR } from '../error-text';

describe('errorText', () => {
  it('우리말 이유는 그대로 보여 준다', () => {
    expect(errorText('이미 존재하는 그룹 이름입니다', '실패')).toBe('이미 존재하는 그룹 이름입니다');
    expect(errorText(new Error('잔액이 부족합니다'), '실패')).toBe('잔액이 부족합니다');
  });

  it('영어 원문과 빈 값은 fallback으로 바꾼다', () => {
    expect(errorText('Group not found', '실패')).toBe('실패');
    expect(errorText(new SyntaxError('Unexpected token <'), '실패')).toBe('실패');
    expect(errorText(undefined, '실패')).toBe('실패');
  });

  it('연결이 끊기면 인터넷 연결을 안내한다', () => {
    expect(errorText(new TypeError('Failed to fetch'), '실패')).toBe(OFFLINE_ERROR);
  });
});
