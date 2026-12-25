import { NextRequest } from 'next/server';
import { PUT, PATCH, DELETE } from '../[id]/route';
import * as savingsService from '@/lib/services/savings.service';
import { prisma } from '@/lib/prisma';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');
jest.mock('@/lib/prisma', () => ({ prisma: { account: { findFirst: jest.fn(), findMany: jest.fn(async () => []) } } }));

jest.mock('@/lib/entitlements-server', () => ({
  requireFeature: jest.fn(async () => null),
}));

// Mock savings service
jest.mock('@/lib/services/savings.service', () => ({
  findSavingsGoal: jest.fn(),
  updateSavingsGoalWithPrimary: jest.fn(),
  togglePrimarySavingsGoal: jest.fn(),
  deleteSavingsGoal: jest.fn(),
}));

describe('PUT /api/savings/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  const mockParams = Promise.resolve({ id: 'savings-1' });

  it('저축 목표를 수정해야 함', async () => {
    const existingGoal = {
      id: 'savings-1',
      name: '여행 자금',
      userId: 'user-1',
    };
    const updatedGoal = {
      ...existingGoal,
      name: '수정된 목표',
      targetAmount: 3000000,
    };

    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(existingGoal);
    (savingsService.updateSavingsGoalWithPrimary as jest.Mock).mockResolvedValue(updatedGoal);

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PUT',
      body: JSON.stringify({
        name: '수정된 목표',
        targetAmount: 3000000,
      }),
    });

    const response = await PUT(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data.name).toBe('수정된 목표');
  });

  it('내 보관 계좌만 이을 수 있고, null이면 연결을 푼다', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue({ id: 'savings-1', userId: 'user-1' });
    const put = (accountId: unknown) =>
      PUT(new NextRequest('http://localhost:3000/api/savings/savings-1', { method: 'PUT', body: JSON.stringify({ accountId }) }), { params: mockParams });

    (prisma.account.findFirst as jest.Mock).mockResolvedValueOnce(null);
    expect((await put('other')).status).toBe(404);
    expect((await put({ not: null })).status).toBe(400);
    expect(savingsService.updateSavingsGoalWithPrimary).not.toHaveBeenCalled();

    (prisma.account.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'a1', isLiving: false });
    expect((await put('a1')).status).toBe(200);
    expect((await put(null)).status).toBe(200);
    expect((savingsService.updateSavingsGoalWithPrimary as jest.Mock).mock.calls.map((call) => call[2].accountId)).toEqual(['a1', null]);
  });

  it('대표 목표로 설정하면 서비스에 isPrimary를 전달해야 함', async () => {
    const existingGoal = { id: 'savings-1', userId: 'user-1' };

    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(existingGoal);
    (savingsService.updateSavingsGoalWithPrimary as jest.Mock).mockResolvedValue({ ...existingGoal, isPrimary: true });

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PUT',
      body: JSON.stringify({
        isPrimary: true,
      }),
    });

    await PUT(request, { params: mockParams });

    expect(savingsService.updateSavingsGoalWithPrimary).toHaveBeenCalledWith(
      'savings-1',
      'user-1',
      expect.objectContaining({ isPrimary: true }),
    );
  });

  it('존재하지 않는 저축 목표는 404 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/savings/invalid-id', {
      method: 'PUT',
      body: JSON.stringify({
        name: '수정',
      }),
    });

    const response = await PUT(request, { params: Promise.resolve({ id: 'invalid-id' }) });
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toBe('Savings goal not found');
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PUT',
      body: JSON.stringify({ name: '수정' }),
    });

    const response = await PUT(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });
});

describe('PATCH /api/savings/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  const mockParams = Promise.resolve({ id: 'savings-1' });

  it('대표 저축 목표를 설정해야 함', async () => {
    const existingGoal = { id: 'savings-1', userId: 'user-1', isPrimary: false };

    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(existingGoal);
    (savingsService.togglePrimarySavingsGoal as jest.Mock).mockResolvedValue({ ...existingGoal, isPrimary: true });

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PATCH',
      body: JSON.stringify({
        isPrimary: true,
      }),
    });

    const response = await PATCH(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data.isPrimary).toBe(true);
    expect(savingsService.togglePrimarySavingsGoal).toHaveBeenCalledWith('savings-1', 'user-1', true);
  });

  it('대표 저축 목표를 해제해야 함', async () => {
    const existingGoal = { id: 'savings-1', userId: 'user-1', isPrimary: true };

    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(existingGoal);
    (savingsService.togglePrimarySavingsGoal as jest.Mock).mockResolvedValue({ ...existingGoal, isPrimary: false });

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PATCH',
      body: JSON.stringify({
        isPrimary: false,
      }),
    });

    const response = await PATCH(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data.isPrimary).toBe(false);
  });

  it('존재하지 않는 저축 목표는 404 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/savings/invalid-id', {
      method: 'PATCH',
      body: JSON.stringify({
        isPrimary: true,
      }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'invalid-id' }) });

    expect(response.status).toBe(404);
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'PATCH',
      body: JSON.stringify({ isPrimary: true }),
    });

    const response = await PATCH(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });
});

describe('DELETE /api/savings/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  const mockParams = Promise.resolve({ id: 'savings-1' });

  it('저축 목표를 소프트 삭제해야 함', async () => {
    const existingGoal = { id: 'savings-1', userId: 'user-1' };

    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(existingGoal);
    (savingsService.deleteSavingsGoal as jest.Mock).mockResolvedValue({ ...existingGoal, deletedAt: new Date() });

    const url = new URL('http://localhost:3000/api/savings/savings-1');

    const request = new NextRequest(url, { method: 'DELETE' });

    const response = await DELETE(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(savingsService.deleteSavingsGoal).toHaveBeenCalledWith('savings-1');
  });

  it('존재하지 않는 저축 목표는 404 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(null);

    const url = new URL('http://localhost:3000/api/savings/invalid-id');

    const request = new NextRequest(url, { method: 'DELETE' });

    const response = await DELETE(request, { params: Promise.resolve({ id: 'invalid-id' }) });
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toBe('Savings goal not found');
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1', {
      method: 'DELETE',
    });

    const response = await DELETE(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockRejectedValue(new Error('Database error'));

    const url = new URL('http://localhost:3000/api/savings/savings-1');

    const request = new NextRequest(url, { method: 'DELETE' });

    const response = await DELETE(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to delete savings goal');
  });
});
