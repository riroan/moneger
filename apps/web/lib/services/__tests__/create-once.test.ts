import { Prisma } from '@prisma/client';
import { createOnce, onceId } from '../create-once';

const ID = '3f2b8c1e-0a4d-4c5e-9b7a-1c2d3e4f5a6b';
const duplicate = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });

describe('createOnce', () => {
  it('처음 온 번호는 그 번호를 id로 만든다', async () => {
    const create = jest.fn().mockResolvedValue('new');
    await expect(createOnce(ID, create, async () => null)).resolves.toBe('new');
    expect(create).toHaveBeenCalledWith(ID);
  });

  it('이미 적힌 번호면 만들지 않고 그것을 돌려준다', async () => {
    const create = jest.fn();
    await expect(createOnce(ID, create, async () => 'saved')).resolves.toBe('saved');
    expect(create).not.toHaveBeenCalled();
  });

  it('거의 동시에 온 같은 번호는 나중 것이 먼저 것을 돌려받는다', async () => {
    const find = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce('saved');
    await expect(createOnce(ID, jest.fn().mockRejectedValue(duplicate), find)).resolves.toBe('saved');
  });

  it('먼저 온 것 때문에 거절됐어도 먼저 것을 돌려받는다 — 다 꺼낸 뒤의 재시도', async () => {
    const find = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce('saved');
    await expect(createOnce(ID, jest.fn().mockRejectedValue(new Error('모은 돈(₩0)보다')), find)).resolves.toBe('saved');
  });

  it('지웠거나 남의 번호면 새 id로 만들고, 다른 오류는 그대로 낸다', async () => {
    const create = jest.fn().mockRejectedValueOnce(duplicate).mockResolvedValue('new');
    await expect(createOnce(ID, create, async () => null)).resolves.toBe('new');
    expect(create).toHaveBeenLastCalledWith();
    await expect(createOnce(ID, jest.fn().mockRejectedValue(new Error('db')), async () => null)).rejects.toThrow('db');
  });

  it('번호의 모양을 확인한다', () => {
    const request = (value?: string) => ({ headers: new Headers(value ? { 'Idempotency-Key': value } : {}) }) as Request;
    expect(onceId(request(ID))).toBe(ID);
    expect(onceId(request("1' or 1=1"))).toBeUndefined();
    expect(onceId(request())).toBeUndefined();
  });
});
