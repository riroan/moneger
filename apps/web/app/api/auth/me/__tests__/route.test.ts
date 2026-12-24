import { NextRequest } from 'next/server';
import { PATCH } from '../route';
import { prisma } from '@/lib/prisma';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');
jest.mock('@/lib/prisma', () => ({ prisma: { user: { update: jest.fn() } } }));

const patch = (body: object) =>
  PATCH(new NextRequest('http://localhost:3000/api/auth/me', { method: 'PATCH', body: JSON.stringify(body) }));

describe('PATCH /api/auth/me', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  it('로그인한 사람의 닉네임만 바꾸고, 비밀번호 같은 것은 돌려주지 않는다', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValue({ id: 'user-1', email: 'a@b.c', name: '새이름', password: 'hash' });
    const res = await patch({ name: '  새이름 ', userId: 'user-2', plan: 'ULTIMATE' });
    expect(res.status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { name: '새이름' } });
    expect((await res.json()).data.user).toEqual({ id: 'user-1', email: 'a@b.c', name: '새이름' });
  });

  it('비었거나 너무 긴 닉네임은 받지 않는다', async () => {
    expect((await patch({ name: '   ' })).status).toBe(400);
    expect((await patch({ name: 'ㄱ'.repeat(101) })).status).toBe(400);
    expect((await patch({ name: { set: 'x' } })).status).toBe(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('로그인하지 않았으면 401', async () => {
    __setMockSessionUserId(null);
    expect((await patch({ name: '새이름' })).status).toBe(401);
  });
});
