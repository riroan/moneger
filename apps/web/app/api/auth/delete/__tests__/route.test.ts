import { NextRequest } from 'next/server';
import { DELETE } from '../route';
import { prisma } from '@/lib/prisma';
import * as authService from '@/lib/services/auth.service';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      deleteMany: jest.fn(),
    },
  },
}));

// Mock auth service
jest.mock('@/lib/services/auth.service', () => ({
  findUserById: jest.fn(),
  verifyPassword: jest.fn(),
}));

describe('DELETE /api/auth/delete', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  const mockUser = {
    id: 'user-1',
    email: 'test@test.com',
    password: 'hashedPassword123',
    name: 'Test User',
    deletedAt: null,
  };

  it('계정을 성공적으로 삭제해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);
    (prisma.user.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({
        password: 'password123',
      }),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data.message).toBe('계정이 삭제되었습니다');
    // 표시만 남기는 게 아니라 실제로, 그 회원만 지운다
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({ where: { id: 'user-1' } });
    expect(response.headers.get('set-cookie')).toMatch(/moneger_session=;/);
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({
        password: 'password123',
      }),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('password가 없으면 400 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue({ id: 'user-1', password: 'hashed' });

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({}),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('비밀번호를 입력해주세요');
  });

  it('사용자를 찾을 수 없으면 404 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({
        password: 'password123',
      }),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toBe('사용자를 찾을 수 없습니다');
  });

  it('비밀번호가 틀리면 401 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({
        password: 'wrongpassword',
      }),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('비밀번호가 일치하지 않습니다');
    expect(prisma.user.deleteMany).not.toHaveBeenCalled();
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockRejectedValue(new Error('Database error'));

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({
        password: 'password123',
      }),
    });

    const response = await DELETE(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to delete account');
  });

  it('Google로만 가입한 계정(비밀번호 없음)은 비밀번호 없이 삭제된다', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue({ ...mockUser, password: null });

    const request = new NextRequest('http://localhost:3000/api/auth/delete', {
      method: 'DELETE',
      body: JSON.stringify({}),
    });

    const response = await DELETE(request);

    expect(response.status).toBe(200);
    expect(authService.verifyPassword).not.toHaveBeenCalled();
    expect(prisma.user.deleteMany).toHaveBeenCalled();
  });
});
