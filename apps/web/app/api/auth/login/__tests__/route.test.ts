import { NextRequest } from 'next/server';
import { POST } from '../route';
import * as authService from '@/lib/services/auth.service';
import { RATE_LIMITS, __resetRateLimits } from '@/lib/rate-limit';

// Mock auth service
jest.mock('@/lib/services/auth.service', () => ({
  findUserByEmail: jest.fn(),
  verifyPassword: jest.fn(),
  publicUser: jest.requireActual('@/lib/services/auth.service').publicUser,
}));

// Mock session issuance (login creates a Session row via prisma)
jest.mock('@/lib/session');

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetRateLimits();
  });

  const from = (ip: string) => ({ 'x-forwarded-for': ip });
  const login = (body: unknown, headers: Record<string, string> = from('203.0.113.1')) =>
    POST(new NextRequest('http://localhost:3000/api/auth/login', { method: 'POST', body: JSON.stringify(body), headers }));

  it.each([{ startsWith: 'a' }, { not: '' }, ['a@b.c'], 1])('이메일 자리에 글자가 아닌 값(%j)이 오면 DB를 찾지 않음', async (email) => {
    const response = await login({ email, password: 'password123' });

    expect(response.status).toBe(400);
    expect(authService.findUserByEmail).not.toHaveBeenCalled();
  });

  it('없는 계정이어도 비밀번호 확인을 똑같이 해서 응답 시간으로 구분되지 않음', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);

    await login({ email: 'nobody@example.com', password: 'password123' });

    expect(authService.verifyPassword).toHaveBeenCalledWith('password123', undefined);
  });

  it('같은 계정을 계속 틀리면 막고, 다른 계정은 그대로 들어올 수 있음', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);
    const { max } = RATE_LIMITS.LOGIN_ACCOUNT_IP;
    for (let i = 0; i < max; i++) expect((await login({ email: 'a@example.com', password: `x${i}` })).status).toBe(401);

    const blocked = await login({ email: 'A@example.com ', password: 'x' });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await blocked.json()).error).toMatch(/15분 뒤에 다시 시도해주세요/);
    expect((await login({ email: 'b@example.com', password: 'x' })).status).toBe(401);
  });

  it('한 곳에서 아무리 두드려도 주인은 다른 곳에서 들어올 수 있음', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'u', email: 'a@example.com', name: null, password: 'h' });
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);
    for (let i = 0; i < RATE_LIMITS.LOGIN_ACCOUNT.max * 2; i++) await login({ email: 'a@example.com', password: 'x' });
    expect((await login({ email: 'a@example.com', password: 'x' })).status).toBe(429);

    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);
    expect((await login({ email: 'a@example.com', password: 'ok' }, from('198.51.100.7'))).status).toBe(200);
  });

  it('모두가 서버 내부 주소로 보이는 환경에서는 한 계정만 막히고 다른 사람은 들어올 수 있음', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'u', email: 'b@example.com', name: null, password: 'h' });
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);
    for (let i = 0; i < RATE_LIMITS.LOGIN_IP.max * 2; i++) await login({ email: 'a@example.com', password: 'x' }, from('10.42.0.1'));
    expect((await login({ email: 'a@example.com', password: 'x' }, from('10.42.0.1'))).status).toBe(429);

    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);
    expect((await login({ email: 'b@example.com', password: 'ok' }, from('10.42.0.1'))).status).toBe(200);
  });

  it('맞게 들어오면 그동안 틀린 횟수를 지움', async () => {
    const user = { id: 'u', email: 'a@example.com', name: null, password: 'h' };
    (authService.findUserByEmail as jest.Mock).mockResolvedValue(user);
    const { max } = RATE_LIMITS.LOGIN_ACCOUNT_IP;
    for (let round = 0; round < 2; round++) {
      (authService.verifyPassword as jest.Mock).mockResolvedValue(false);
      for (let i = 0; i < max - 1; i++) await login({ email: 'a@example.com', password: 'x' });
      (authService.verifyPassword as jest.Mock).mockResolvedValue(true);
      expect((await login({ email: 'a@example.com', password: 'ok' })).status).toBe(200);
    }
  });

  it('다른 사이트에서 보낸 로그인 요청은 거절함', async () => {
    const response = await login({ email: 'a@example.com', password: 'x' }, { 'sec-fetch-site': 'cross-site' });
    expect(response.status).toBe(403);
  });

  it('화면에 필요한 정보만 돌려줌', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'u', email: 'a@example.com', name: '이름', password: 'h', googleSub: 'g', plan: 'PRO', deletedAt: null });
    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);

    const { data } = await (await login({ email: 'a@example.com', password: 'ok' })).json();
    expect(data.user).toEqual({ id: 'u', email: 'a@example.com', name: '이름' });
  });

  it('올바른 이메일과 비밀번호로 로그인에 성공해야 함', async () => {
    const mockUser = {
      id: 'user-1',
      email: 'test@example.com',
      name: '테스트',
      password: 'hashed_password',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    (authService.findUserByEmail as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);

    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'password123',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data.user).toMatchObject({
      id: 'user-1',
      email: 'test@example.com',
      name: '테스트',
    });
    expect(data.data.user.password).toBeUndefined();
    expect(data.data.accessToken).toBe('mock-token');
    expect(response.cookies.get('moneger_session')?.value).toBe('mock-token');
  });

  it('존재하지 않는 이메일로 로그인 시 401 에러를 반환해야 함', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'nonexistent@example.com',
        password: 'password123',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('이메일 또는 비밀번호가 올바르지 않습니다');
  });

  it('잘못된 비밀번호로 로그인 시 401 에러를 반환해야 함', async () => {
    const mockUser = {
      id: 'user-1',
      email: 'test@example.com',
      name: '테스트',
      password: 'hashed_password',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    (authService.findUserByEmail as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);

    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'wrongpassword',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('이메일 또는 비밀번호가 올바르지 않습니다');
  });

  it('이메일이 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        password: 'password123',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('이메일과 비밀번호를 입력해주세요');
  });

  it('비밀번호가 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('이메일과 비밀번호를 입력해주세요');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (authService.findUserByEmail as jest.Mock).mockRejectedValue(new Error('Database error'));

    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'password123',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to login');
  });

  it('Google로만 가입한 계정(비밀번호 없음)은 비밀번호 로그인이 안 된다', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-1', email: 'g@example.com', password: null });

    const request = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'g@example.com', password: 'anything' }),
    });

    const response = await POST(request);

    expect(response.status).toBe(401);
    // 확인은 똑같이 거친다 — 건너뛰면 응답이 빨라져 Google 가입자라는 것이 드러난다
    expect(authService.verifyPassword).toHaveBeenCalledWith('anything', null);
  });
});
