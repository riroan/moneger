import { NextRequest } from 'next/server';
import { GET } from '../callback/route';
import { prisma } from '@/lib/prisma';
import { __setMockSessionUserId, createSession } from '@/lib/session';

jest.mock('@/lib/session');
jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() } },
}));

const findUnique = prisma.user.findUnique as jest.Mock;

function idToken(claims: Record<string, unknown>) {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${part({ alg: 'RS256' })}.${part(claims)}.sig`;
}

const GOOD = {
  iss: 'https://accounts.google.com',
  aud: 'client-1',
  sub: 'g-123',
  email: 'Me@Example.com',
  email_verified: true,
  name: '나',
};

function googleReturns(claims: Record<string, unknown>) {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ id_token: idToken(claims) }) });
}

function callback(state = 'login.abc', cookieState: string | null = state) {
  const headers: Record<string, string> = { 'x-forwarded-host': 'money.riroan.com', 'x-forwarded-proto': 'https' };
  if (cookieState) headers.cookie = `moneger_google_state=${cookieState}`;
  return GET(new NextRequest(`http://localhost:3000/api/auth/google/callback?code=c&state=${state}`, { headers }));
}

describe('GET /api/auth/google/callback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GOOGLE_CLIENT_ID = 'client-1';
    __setMockSessionUserId('user-1');
    googleReturns(GOOD);
  });

  it('state 쿠키가 다르면 로그인 화면으로 (CSRF)', async () => {
    const res = await callback('login.abc', 'login.other');
    expect(res.headers.get('location')).toBe('https://money.riroan.com/login?error=google_state');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('연결된 계정이면 그 계정으로 로그인', async () => {
    findUnique.mockResolvedValueOnce({ id: 'user-9', deletedAt: null });
    const res = await callback();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/');
    expect(createSession).toHaveBeenCalledWith('user-9', expect.anything());
    expect(res.headers.get('set-cookie')).toContain('moneger_session=mock-token');
  });

  it('처음 보는 Google 계정이면 가입 (이메일은 소문자로)', async () => {
    findUnique.mockResolvedValue(null);
    (prisma.user.create as jest.Mock).mockResolvedValue({ id: 'new-1' });
    const res = await callback();
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { email: 'me@example.com', name: '나', googleSub: 'g-123' },
    });
    expect(createSession).toHaveBeenCalledWith('new-1', expect.anything());
    expect(res.headers.get('location')).toBe('https://money.riroan.com/');
  });

  it('같은 이메일의 기존 계정은 자동으로 합치지 않는다', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'user-1', deletedAt: null });
    const res = await callback();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/login?error=google_email_exists');
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
  });

  it('Google이 이메일을 확인하지 않았으면 거절', async () => {
    googleReturns({ ...GOOD, email_verified: false });
    const res = await callback();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/login?error=google_failed');
    expect(createSession).not.toHaveBeenCalled();
  });

  it('다른 앱용 토큰(aud 불일치)은 거절', async () => {
    googleReturns({ ...GOOD, aud: 'someone-else' });
    const res = await callback();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/login?error=google_failed');
  });

  it('연결 모드: 로그인한 계정에 Google 계정을 붙인다', async () => {
    findUnique.mockResolvedValueOnce(null);
    const res = await callback('link.abc');
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { googleSub: 'g-123' } });
    expect(res.headers.get('location')).toBe('https://money.riroan.com/settings?google=linked');
  });

  it('연결 모드: 다른 계정에 이미 연결된 Google 계정은 거절', async () => {
    findUnique.mockResolvedValueOnce({ id: 'user-2', deletedAt: null });
    const res = await callback('link.abc');
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/settings?google=taken');
  });

  it('연결 모드: 로그인이 풀려 있으면 로그인 화면으로', async () => {
    __setMockSessionUserId(null);
    findUnique.mockResolvedValueOnce(null);
    const res = await callback('link.abc');
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(res.headers.get('location')).toBe('https://money.riroan.com/login');
  });
});
