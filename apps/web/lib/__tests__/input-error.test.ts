/** @jest-environment node */
import { InputError, inputErrorResponse } from '@/lib/input-error';

describe('입력 오류만 이유를 돌려준다', () => {
  it('입력 오류는 400, 없는 항목은 404', () => {
    expect(inputErrorResponse(new InputError('name is required')).status).toBe(400);
    expect(inputErrorResponse(new InputError('not found')).status).toBe(404);
  });

  it('DB 오류는 다시 던져 원문이 밖으로 나가지 않는다', () => {
    const db = new Error("Can't reach database server at `10.0.0.3:3306`");
    expect(() => inputErrorResponse(db)).toThrow(db);
  });
});
