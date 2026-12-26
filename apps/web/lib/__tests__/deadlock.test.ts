import { Prisma } from '@prisma/client';
import { retryOnDeadlock } from '../deadlock';

const known = (code: string, meta?: Record<string, unknown>) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: '6', meta });

it('교착으로 취소된 트랜잭션은 다시 한다 — 날 SQL에서 걸린 것도', async () => {
  const run = jest.fn().mockRejectedValueOnce(known('P2034')).mockRejectedValueOnce(known('P2010', { code: '1213' })).mockResolvedValue('됨');
  expect(await retryOnDeadlock(run)('인자')).toBe('됨');
  expect(run.mock.calls).toEqual([['인자'], ['인자'], ['인자']]);
});

it('네 번 해도 안 되면 그대로 던지고, 다른 오류는 다시 하지 않는다', async () => {
  const stuck = jest.fn().mockRejectedValue(known('P2034'));
  await expect(retryOnDeadlock(stuck)()).rejects.toMatchObject({ code: 'P2034' });
  expect(stuck).toHaveBeenCalledTimes(4);
  for (const error of [known('P2002'), known('P2010', { code: '1064' }), new Error('거절')]) {
    const refused = jest.fn().mockRejectedValue(error);
    await expect(retryOnDeadlock(refused)()).rejects.toBe(error);
    expect(refused).toHaveBeenCalledTimes(1);
  }
});
