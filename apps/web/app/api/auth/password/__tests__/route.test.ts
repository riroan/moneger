import { NextRequest } from 'next/server';
import { PATCH } from '../route';
import { prisma } from '@/lib/prisma';
import * as authService from '@/lib/services/auth.service';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      update: jest.fn(),
    },
  },
}));

// Mock auth service
jest.mock('@/lib/services/auth.service', () => ({
  findUserById: jest.fn(),
  verifyPassword: jest.fn(),
  hashPassword: jest.fn(),
}));

describe('PATCH /api/auth/password', () => {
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

  it('비밀번호를 성공적으로 변경해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(true);
    (authService.hashPassword as jest.Mock).mockResolvedValue('newHashedPassword');
    (prisma.user.update as jest.Mock).mockResolvedValue({
      ...mockUser,
      password: 'newHashedPassword',
    });

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword123!',
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.message).toBe('비밀번호가 변경되었습니다');
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword123!',
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('필수 필드가 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        // newPassword 누락
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('모든 필드를 입력해주세요');
  });

  it('새 비밀번호가 8자 미만이면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        newPassword: '12345', // 5자
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('비밀번호는 최소 8자 이상이어야 합니다');
  });

  it('사용자를 찾을 수 없으면 404 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword123!',
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toBe('사용자를 찾을 수 없습니다');
  });

  it('현재 비밀번호가 틀리면 401 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(mockUser);
    (authService.verifyPassword as jest.Mock).mockResolvedValue(false);

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'wrongPassword',
        newPassword: 'newPassword123!',
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('현재 비밀번호가 일치하지 않습니다');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (authService.findUserById as jest.Mock).mockRejectedValue(new Error('Database error'));

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword123!',
      }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to change password');
  });

  it('Google로만 가입한 계정(비밀번호 없음)은 현재 비밀번호 없이 비밀번호를 만든다', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue({ ...mockUser, password: null });
    (authService.hashPassword as jest.Mock).mockResolvedValue('newHashedPassword');

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ newPassword: 'newPassword123!' }),
    });

    const response = await PATCH(request);

    expect(response.status).toBe(200);
    expect(authService.verifyPassword).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { password: 'newHashedPassword' },
    });
  });

  it('비밀번호가 있는 계정은 현재 비밀번호 없이 바꿀 수 없다', async () => {
    (authService.findUserById as jest.Mock).mockResolvedValue(mockUser);

    const request = new NextRequest('http://localhost:3000/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ newPassword: 'newPassword123!' }),
    });

    const response = await PATCH(request);

    expect(response.status).toBe(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
