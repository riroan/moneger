import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';
import {
  listConnections,
  createConnection,
  deleteConnection,
  renameAccount,
  testCredentials,
  replaceKeys,
  DuplicateBrokerageConnectionError,
} from '../brokerage.service';
import { createBrokerageClient } from '../brokerage/factory';
import { decryptCredentialObject, encryptCredentialObject } from '../crypto.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    brokerageConnection: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    brokerageAccount: { findFirst: jest.fn(), update: jest.fn() },
  },
}));

jest.mock('../brokerage/factory', () => ({
  createBrokerageClient: jest.fn(),
}));

const prismaMock = prisma as unknown as {
  brokerageAccount: { findFirst: jest.Mock; update: jest.Mock };
  brokerageConnection: {
    findMany: jest.Mock;
    create: jest.Mock;
    findFirst: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
};
const factoryMock = createBrokerageClient as jest.Mock;

describe('brokerage.service', () => {
  const originalKey = process.env.BROKERAGE_ENC_KEY;
  beforeAll(() => {
    process.env.BROKERAGE_ENC_KEY = randomBytes(32).toString('base64');
  });
  afterAll(() => {
    process.env.BROKERAGE_ENC_KEY = originalKey;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.brokerageConnection.findFirst.mockResolvedValue(null);
  });

  describe('replaceKeys', () => {
    const stored = (credentials: unknown) => ({ broker: 'KIS', ...encryptCredentialObject(credentials, { userId: 'user-1', broker: 'KIS' }) });
    const old = { appKey: 'OLD', appSecret: 'OLDS', accountNo: '12345678-01', paper: false };

    it('증권사가 받아 준 새 키만 바꾸고 계좌번호는 그대로 둔다', async () => {
      const validateCredentials = jest.fn();
      factoryMock.mockReturnValue({ validateCredentials });
      prismaMock.brokerageConnection.findFirst.mockResolvedValue(stored(old));
      prismaMock.brokerageConnection.updateMany.mockResolvedValue({ count: 1 });

      // 계좌번호를 함께 보내도 바꾸지 않는다 — 다른 계좌가 되면 앞 계좌의 잔고가 합계에 남는다
      expect(await replaceKeys('user-1', 'c1', { appKey: 'NEW', appSecret: 'NEWS', accountNo: '99999999-01' })).toEqual({ id: 'c1' });

      const next = { ...old, appKey: 'NEW', appSecret: 'NEWS' };
      expect(factoryMock).toHaveBeenCalledWith('KIS', next);
      const { where, data } = prismaMock.brokerageConnection.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'c1', userId: 'user-1', deletedAt: null });
      const blob = { ciphertext: Buffer.from(data.ciphertext), iv: Buffer.from(data.iv), authTag: Buffer.from(data.authTag) };
      expect(decryptCredentialObject(blob, { userId: 'user-1', broker: 'KIS' })).toEqual(next);
    });

    it('증권사가 거절하면 쓰던 키를 그대로 둔다', async () => {
      factoryMock.mockReturnValue({ validateCredentials: jest.fn().mockRejectedValue(new Error('auth')) });
      prismaMock.brokerageConnection.findFirst.mockResolvedValue(stored(old));
      await expect(replaceKeys('user-1', 'c1', { appKey: 'NEW', appSecret: 'NEWS' })).rejects.toThrow('auth');
      expect(prismaMock.brokerageConnection.updateMany).not.toHaveBeenCalled();
    });

    it('남의 연결이면 null, 빈 키면 증권사에 묻지 않는다', async () => {
      expect(await replaceKeys('user-2', 'c1', { appKey: 'NEW', appSecret: 'NEWS' })).toBeNull();
      prismaMock.brokerageConnection.findFirst.mockResolvedValue(stored(old));
      await expect(replaceKeys('user-1', 'c1', { appKey: 'NEW', appSecret: ' ' })).rejects.toThrow('새 키를 입력해주세요');
      expect(factoryMock).not.toHaveBeenCalled();
    });
  });

  describe('createConnection', () => {
    it('자격증명을 암호화해 저장하고 평문은 넘기지 않는다', async () => {
      prismaMock.brokerageConnection.create.mockResolvedValue({ id: 'c1', broker: 'KIS' });
      await createConnection('user-1', {
        broker: 'KIS',
        label: '내 한투',
        credentials: { appKey: 'AK', appSecret: 'AS', accountNo: '12345678-01' },
      });

      const arg = prismaMock.brokerageConnection.create.mock.calls[0][0];
      expect(arg.data.userId).toBe('user-1');
      expect(arg.data.broker).toBe('KIS');
      expect(arg.data.ciphertext).toBeInstanceOf(Uint8Array);
      expect(arg.data.iv).toBeInstanceOf(Uint8Array);
      expect(arg.data.authTag).toBeInstanceOf(Uint8Array);
      expect(arg.data.ciphertext.length).toBeGreaterThan(0);
      // 평문 자격증명이 data에 절대 없어야 함
      expect(arg.data).not.toHaveProperty('credentials');
      expect(JSON.stringify(arg.data)).not.toContain('appSecret');
      expect(JSON.stringify(arg.data)).not.toContain('AS');
      // 안전 select 사용 (ciphertext 미반환)
      expect(arg.select).not.toHaveProperty('ciphertext');
    });

    it('같은 사용자에게 같은 증권사 연결이 있으면 생성하지 않는다', async () => {
      prismaMock.brokerageConnection.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(
        createConnection('user-1', {
          broker: 'KIS',
          label: '두 번째 한투',
          credentials: { appKey: 'AK', appSecret: 'AS', accountNo: '12345678-01' },
        })
      ).rejects.toBeInstanceOf(DuplicateBrokerageConnectionError);
      expect(prismaMock.brokerageConnection.create).not.toHaveBeenCalled();
    });
  });

  describe('deleteConnection', () => {
    it('소유 연결이면 soft-delete + 자격증명 wipe', async () => {
      prismaMock.brokerageConnection.findFirst.mockResolvedValue({ id: 'c1' });
      prismaMock.brokerageConnection.update.mockResolvedValue({});
      const res = await deleteConnection('user-1', 'c1');
      expect(res).toEqual({ id: 'c1' });
      const updateArg = prismaMock.brokerageConnection.update.mock.calls[0][0];
      expect(updateArg.data.deletedAt).toBeInstanceOf(Date);
      expect(updateArg.data.status).toBe('DISABLED');
      expect(updateArg.data.ciphertext.length).toBe(0);
      expect(updateArg.data.iv.length).toBe(0);
      expect(updateArg.data.authTag.length).toBe(0);
    });

    it('소유 연결이 없으면 null, update 호출 안 함', async () => {
      prismaMock.brokerageConnection.findFirst.mockResolvedValue(null);
      const res = await deleteConnection('user-1', 'nope');
      expect(res).toBeNull();
      expect(prismaMock.brokerageConnection.update).not.toHaveBeenCalled();
    });
  });

  describe('renameAccount', () => {
    it('별명은 nickname에 쓴다 — displayName은 동기화가 덮어써서 사용자 입력이 사라진다', async () => {
      prismaMock.brokerageAccount.findFirst.mockResolvedValue({ id: 'a1' });
      prismaMock.brokerageAccount.update.mockResolvedValue({ id: 'a1', displayName: '15701059472', nickname: '주력 계좌' });

      await renameAccount('user-1', 'a1', '  주력 계좌  ');

      const updateArg = prismaMock.brokerageAccount.update.mock.calls[0][0];
      expect(updateArg.data).toEqual({ nickname: '주력 계좌' }); // 공백 제거, displayName 미변경
    });

    it('빈 문자열이면 별명을 지워 계좌번호로 되돌린다', async () => {
      prismaMock.brokerageAccount.findFirst.mockResolvedValue({ id: 'a1' });
      prismaMock.brokerageAccount.update.mockResolvedValue({ id: 'a1', displayName: '15701059472', nickname: null });

      await renameAccount('user-1', 'a1', '   ');

      expect(prismaMock.brokerageAccount.update.mock.calls[0][0].data).toEqual({ nickname: null });
    });

    // 계좌 id만 알면 남의 계좌 이름을 바꿀 수 있으면 안 된다. 소유 검사는 connection.userId로 한다.
    it('남의 계좌면 null, update 호출 안 함', async () => {
      prismaMock.brokerageAccount.findFirst.mockResolvedValue(null);

      const res = await renameAccount('user-1', 'someone-elses', '별명');

      expect(res).toBeNull();
      expect(prismaMock.brokerageAccount.update).not.toHaveBeenCalled();
      const whereArg = prismaMock.brokerageAccount.findFirst.mock.calls[0][0].where;
      expect(whereArg.connection).toEqual({ userId: 'user-1', deletedAt: null });
    });
  });

  describe('testCredentials', () => {
    it('클라이언트를 만들어 validateCredentials를 호출', async () => {
      const validate = jest.fn().mockResolvedValue(undefined);
      factoryMock.mockReturnValue({ validateCredentials: validate });
      await testCredentials('KIS', { appKey: 'AK' });
      expect(factoryMock).toHaveBeenCalledWith('KIS', { appKey: 'AK' });
      expect(validate).toHaveBeenCalled();
    });

    it('validateCredentials가 throw하면 전파', async () => {
      factoryMock.mockReturnValue({
        validateCredentials: jest.fn().mockRejectedValue(new Error('bad creds')),
      });
      await expect(testCredentials('KIS', {})).rejects.toThrow('bad creds');
    });
  });

  describe('listConnections', () => {
    it('userId + deletedAt:null + 안전 select로 조회', async () => {
      prismaMock.brokerageConnection.findMany.mockResolvedValue([]);
      await listConnections('user-1');
      const arg = prismaMock.brokerageConnection.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({ userId: 'user-1', deletedAt: null });
      expect(arg.select).not.toHaveProperty('ciphertext');
    });
  });
});
