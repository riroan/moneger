import { prisma } from '@/lib/prisma';
import { BROKERAGE_CONNECTION_SELECT } from '@/lib/prisma-selects';
import { Refusal } from '@/lib/refusal';
import { decryptCredentialObject, encryptCredentialObject } from './crypto.service';
import { createBrokerageClient } from './brokerage/factory';
import type { Broker } from './brokerage/types';

interface CreateConnectionInput {
  broker: Broker;
  label?: string | null;
  credentials: unknown; // 증권사별 자격증명 객체 (KIS: {appKey, appSecret, accountNo, paper?})
}

export class DuplicateBrokerageConnectionError extends Error {
  constructor(readonly broker: Broker) {
    super('brokerage connection already exists');
    this.name = 'DuplicateBrokerageConnectionError';
  }
}

export async function ensureBrokerageSlotAvailable(userId: string, broker: Broker): Promise<void> {
  const existing = await prisma.brokerageConnection.findFirst({
    where: { userId, broker, deletedAt: null },
    select: { id: true },
  });
  if (existing) {
    throw new DuplicateBrokerageConnectionError(broker);
  }
}

/** 사용자의 연결 목록 (자격증명 제외). */
export function listConnections(userId: string) {
  return prisma.brokerageConnection.findMany({
    where: { userId, deletedAt: null },
    select: BROKERAGE_CONNECTION_SELECT,
    orderBy: { createdAt: 'asc' },
  });
}

/** 자격증명을 검증한 뒤 암호화 저장. 평문은 저장하지 않는다. */
export async function createConnection(userId: string, input: CreateConnectionInput) {
  const { broker, label, credentials } = input;
  await ensureBrokerageSlotAvailable(userId, broker);

  return prisma.brokerageConnection.create({
    data: { userId, broker, label: label ?? null, ...sealed(credentials, userId, broker) },
    select: BROKERAGE_CONNECTION_SELECT,
  });
}

function sealed(credentials: unknown, userId: string, broker: Broker) {
  const blob = encryptCredentialObject(credentials, { userId, broker });
  // Prisma Bytes는 Uint8Array<ArrayBuffer>를 기대 — Buffer를 복사 변환
  return {
    ciphertext: new Uint8Array(blob.ciphertext),
    iv: new Uint8Array(blob.iv),
    authTag: new Uint8Array(blob.authTag),
  };
}

/** 증권사가 새로 내주는 것. 계좌번호·모의투자 여부는 처음 연결할 때 적은 것을 그대로 쓴다 */
const KEY_FIELDS: Record<Broker, readonly string[]> = {
  KIS: ['appKey', 'appSecret'],
  TOSS: ['clientId', 'clientSecret'],
};

/**
 * 만료됐거나 다시 발급받은 키로 바꾼다. 지우고 다시 연결하면 별명·저축 목표 연결과 지난달까지의 잔고가 끊긴다.
 * 증권사가 새 키를 받아 줄 때만 저장한다(아니면 throw). 없는 연결이면 null.
 */
export async function replaceKeys(userId: string, id: string, keys: Record<string, unknown>) {
  const conn = await prisma.brokerageConnection.findFirst({
    where: { id, userId, deletedAt: null },
    select: { broker: true, ciphertext: true, iv: true, authTag: true },
  });
  if (!conn) return null;

  const broker = conn.broker as Broker;
  const fresh = KEY_FIELDS[broker].map((field) => [field, keys[field]] as const);
  if (fresh.some(([, value]) => typeof value !== 'string' || value.trim() === '')) throw new Refusal('새 키를 입력해주세요');
  const current = decryptCredentialObject<Record<string, unknown>>(
    { ciphertext: Buffer.from(conn.ciphertext), iv: Buffer.from(conn.iv), authTag: Buffer.from(conn.authTag) },
    { userId, broker }
  );
  const next = { ...current, ...Object.fromEntries(fresh) };
  await testCredentials(broker, next);
  // 확인하는 사이에 지웠으면 지운 연결에 키를 되살리지 않는다
  const { count } = await prisma.brokerageConnection.updateMany({
    where: { id, userId, deletedAt: null },
    data: sealed(next, userId, broker),
  });
  return count === 0 ? null : { id };
}

/** 소프트 삭제 + 자격증명 wipe(스냅샷은 과거 리포트를 위해 보존). 소유자만. */
export async function deleteConnection(userId: string, id: string) {
  const conn = await prisma.brokerageConnection.findFirst({
    where: { id, userId, deletedAt: null },
    select: { id: true },
  });
  if (!conn) return null;

  await prisma.brokerageConnection.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      status: 'DISABLED',
      // 자격증명 wipe — 평문 복구 불가
      ciphertext: new Uint8Array(0),
      iv: new Uint8Array(0),
      authTag: new Uint8Array(0),
      failureReason: null,
    },
  });
  return { id };
}

/**
 * 계좌 별명 설정. 빈 문자열이면 별명을 지워 증권사가 준 이름(계좌번호)으로 되돌린다.
 *
 * `displayName`이 아니라 `nickname`에 쓴다 — displayName은 동기화마다 덮어써져서
 * 사용자 입력이 다음 sync에 사라진다(`syncConnection`의 upsert update절).
 */
export async function renameAccount(userId: string, accountId: string, nickname: string) {
  const account = await prisma.brokerageAccount.findFirst({
    where: { id: accountId, connection: { userId, deletedAt: null } },
    select: { id: true },
  });
  if (!account) return null;

  const trimmed = nickname.trim();
  const updated = await prisma.brokerageAccount.update({
    where: { id: accountId },
    data: { nickname: trimmed === '' ? null : trimmed },
    select: { id: true, displayName: true, nickname: true },
  });
  return updated;
}

/** 저장 전 "연결 테스트": 자격증명으로 클라이언트를 만들어 토큰 발급을 시도. 실패 시 throw. */
export async function testCredentials(broker: Broker, credentials: unknown): Promise<void> {
  const client = createBrokerageClient(broker, credentials);
  await client.validateCredentials();
}
