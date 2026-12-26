import { Prisma } from '@prisma/client';

const MAX_ATTEMPTS = 4;

/** 두 저장이 서로의 잠금을 기다려 DB가 한쪽을 취소했다. 날 SQL(lockUser)에서 걸리면 번호가 다르다 */
function isDeadlock(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return error.code === 'P2034' || (error.code === 'P2010' && String(error.meta?.code) === '1213');
}

/**
 * 트랜잭션이 교착으로 취소되면 다시 한다 — DB가 이미 처음으로 되돌린 뒤라 그대로 다시 하면 된다.
 * 표가 작으면 DB가 인덱스 대신 표를 통째로 훑으며 잠가서, 서로 다른 두 사람이 동시에 적어도 한쪽이 '저장하지 못했습니다'였다.
 * 그래서 트랜잭션에 넘기는 함수는 두 번 불려도 되어야 한다(바깥 변수에 쌓지 않는다).
 */
export function retryOnDeadlock<A extends unknown[], R>(run: (...args: A) => Promise<R>) {
  return async (...args: A): Promise<R> => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await run(...args);
      } catch (error) {
        if (attempt === MAX_ATTEMPTS || !isDeadlock(error)) throw error;
        // 같은 순간에 다시 부딪치지 않게 조금씩 다르게 쉰다
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 30 * attempt));
      }
    }
  };
}
