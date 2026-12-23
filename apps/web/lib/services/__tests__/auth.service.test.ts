import { hashPassword, publicUser, verifyPassword } from '../auth.service';

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

describe('verifyPassword', () => {
  it('맞는 비밀번호만 통과', async () => {
    const hash = await hashPassword('Password123!');
    expect(await verifyPassword('Password123!', hash)).toBe(true);
    expect(await verifyPassword('Password123?', hash)).toBe(false);
  });

  it('저장된 비밀번호가 없으면 false지만, 드는 시간은 같음', async () => {
    const hash = await hashPassword('Password123!');
    const time = async (stored: string | null) => {
      const start = performance.now();
      for (let i = 0; i < 3; i++) expect(await verifyPassword('wrong', stored)).toBe(false);
      return performance.now() - start;
    };
    const [none, some] = [await time(null), await time(hash)];
    expect(none).toBeGreaterThan(some / 3);
  });
});

it('publicUser는 적어 둔 것만 내보냄', () => {
  const row = { id: 'u', email: 'a@b.c', name: null, password: 'h', googleSub: 'g', deletedAt: null };
  expect(publicUser(row)).toEqual({ id: 'u', email: 'a@b.c', name: null });
});
