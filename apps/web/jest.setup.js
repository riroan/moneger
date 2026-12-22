// Jest DOM 매처 추가
import '@testing-library/jest-dom'

// Import ponyfills from edge-runtime (TextEncoder/TextDecoder already set in jest.globals.js)
import { Headers, Request, Response } from '@edge-runtime/ponyfill'

// Setup edge-runtime polyfills for Next.js API routes
global.Headers = Headers
global.Request = Request
global.Response = Response

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
}
global.localStorage = localStorageMock

// Mock fetch
global.fetch = jest.fn()

// 각 테스트 전에 모든 mock 초기화
beforeEach(() => {
  jest.clearAllMocks()

  // localStorage mock도 재설정
  localStorageMock.getItem.mockReturnValue(null)
  localStorageMock.setItem.mockClear()
  localStorageMock.removeItem.mockClear()
  localStorageMock.clear.mockClear()
})

// 계좌 서비스는 잔액 계산 곳곳(요약·월간 자산·고정비·위시리스트)에서 불리는데, 각 테스트의 prisma 목에는
// 계좌 테이블이 없다. 기본은 '계좌 없음'(offset 0, 보관 계좌 0)으로 두고, 계좌 테스트만 jest.unmock으로 실제 모듈을 쓴다.
jest.mock('@/lib/services/account.service', () => {
  const actual = jest.requireActual('@/lib/services/account.service');
  return {
    ...actual,
    getLivingAccount: jest.fn().mockResolvedValue(null),
    getLivingOffsetAt: jest.fn().mockResolvedValue(0),
    getCashBalanceAt: jest.fn().mockResolvedValue(0),
    getAccountAdjustmentTotal: jest.fn().mockResolvedValue(0),
    getStorageTotalsAt: jest.fn().mockResolvedValue({ cash: 0, savings: 0, other: 0, linkedGoalIds: new Set() }),
  };
});
