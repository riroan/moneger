import { Prisma } from '@prisma/client';
import { ONCE_HEADER } from '@/lib/constants';

/** 앱이 요청에 붙인 번호(lib/client/post-once.ts). 모양이 다르면 없는 것으로 본다 */
export function onceId(request: Request): string | undefined {
  const id = request.headers.get(ONCE_HEADER)?.toLowerCase();
  return id && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? id : undefined;
}

/**
 * 같은 번호로 두 번 온 저장을 한 번만 적는다. 번호를 새 행의 id로 써서 DB의 기본 키가 막게 하므로 따로 적어 둘 표가 없다.
 * `find`는 그 번호의 행을 이 사용자의 것 중에서만 찾는다. 이미 지웠거나 남의 것이면 새 id로 만든다.
 */
export async function createOnce<T>(
  id: string | undefined,
  create: (id?: string) => Promise<T>,
  find: (id: string) => Promise<T | null>
): Promise<T> {
  if (!id) return create();
  const saved = await find(id);
  if (saved) return saved;
  try {
    return await create(id);
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
    // 거의 동시에 온 같은 요청이 먼저 적었거나, 지운 행이 그 번호를 쓰고 있다
    return (await find(id)) ?? create();
  }
}
