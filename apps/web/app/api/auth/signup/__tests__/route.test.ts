import { NextRequest } from 'next/server';
import { POST } from '../route';
import { prisma } from '@/lib/prisma';
import * as authService from '@/lib/services/auth.service';
import { RATE_LIMITS, __resetRateLimits } from '@/lib/rate-limit';

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      create: jest.fn(),
    },
  },
}));

// Mock auth service
jest.mock('@/lib/services/auth.service', () => ({
  findUserByEmail: jest.fn(),
  hashPassword: jest.fn(),
  publicUser: jest.requireActual('@/lib/services/auth.service').publicUser,
}));

describe('POST /api/auth/signup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetRateLimits();
  });

  const signup = (body: unknown, ip = '203.0.113.7') =>
    POST(
      new NextRequest('http://localhost:3000/api/auth/signup', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } })
    );

  it('한 곳에서 가입 여부를 계속 물어보면 막음', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-1' });
    for (let i = 0; i < RATE_LIMITS.SIGNUP_IP.max; i++) {
      expect((await signup({ email: `a${i}@example.com`, password: 'Password123!' })).status).toBe(409);
    }
    expect((await signup({ email: 'z@example.com', password: 'Password123!' })).status).toBe(429);
  });

  it('모두가 서버 내부 주소 하나로 보일 때 한 사람이 남의 가입을 막지 못함', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-1' });
    for (let i = 0; i <= RATE_LIMITS.SIGNUP_IP.max; i++) {
      expect((await signup({ email: `a${i}@example.com`, password: 'Password123!' }, '10.0.0.4')).status).toBe(409);
    }
  });

  it('bcrypt가 버리는 72바이트 뒤까지 쓴 비밀번호는 받지 않음', async () => {
    const response = await signup({ email: 'a@example.com', password: 'Aa1!' + 'x'.repeat(69) });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/너무 깁니다/);
  });

  it('너무 큰 본문과 깨진 본문은 읽지 않고 거절함', async () => {
    expect((await signup({ email: 'a@example.com', password: 'Password123!', name: 'x'.repeat(20_000) })).status).toBe(400);
    const broken = new NextRequest('http://localhost:3000/api/auth/signup', { method: 'POST', body: '{"email":' });
    expect((await POST(broken)).status).toBe(400);
    expect(authService.findUserByEmail).not.toHaveBeenCalled();
  });

  it('새 사용자를 성공적으로 생성해야 함', async () => {
    const mockUser = {
      id: 'user-1',
      email: 'newuser@example.com',
      name: '새 사용자',
      password: 'hashed_password',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    (authService.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (authService.hashPassword as jest.Mock).mockResolvedValue('hashed_password');
    (prisma.user.create as jest.Mock).mockResolvedValue(mockUser);

    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'newuser@example.com',
        password: 'Password123!',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.data.user).toMatchObject({
      id: 'user-1',
      email: 'newuser@example.com',
      name: '새 사용자',
    });
    expect(data.data.user.password).toBeUndefined();
  });

  it('이미 존재하는 이메일로 가입 시 409 에러를 반환해야 함', async () => {
    const existingUser = {
      id: 'user-1',
      email: 'existing@example.com',
      name: '기존 사용자',
      password: 'hashed_password',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    (authService.findUserByEmail as jest.Mock).mockResolvedValue(existingUser);

    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'existing@example.com',
        password: 'Password123!',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error).toBe('이미 사용 중인 이메일입니다');
  });

  it('이메일이 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        password: 'Password123!',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('이메일과 비밀번호를 입력해주세요');
  });

  it('비밀번호가 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'newuser@example.com',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('이메일과 비밀번호를 입력해주세요');
  });

  it('비밀번호가 8자 미만이면 400 에러를 반환해야 함', async () => {
    (authService.findUserByEmail as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'newuser@example.com',
        password: 'Pass1',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('비밀번호는 최소 8자 이상이어야 합니다');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (authService.findUserByEmail as jest.Mock).mockRejectedValue(new Error('Database error'));

    const request = new NextRequest('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'newuser@example.com',
        password: 'Password123!',
        name: '새 사용자',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to signup');
  });
});
