import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * 탈퇴는 User 한 행을 지우고 나머지는 DB의 cascade에 맡긴다.
 * 새 표를 만들 때 Cascade를 빠뜨리면 탈퇴가 실패하거나 데이터가 남으므로 스키마를 직접 검사한다.
 */
const schema = readFileSync(join(__dirname, '../../prisma/schema.prisma'), 'utf8');
const models = [...schema.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)].map(([, name, body]) => ({ name, body }));

describe('회원 탈퇴 시 삭제 범위', () => {
  it('userId를 가진 모든 표가 User와 Cascade로 이어져 있다', () => {
    const owned = models.filter((m) => /^\s+userId\s/m.test(m.body));
    expect(owned.length).toBeGreaterThan(15);
    const missing = owned.filter((m) => !/\sUser\s+@relation\(fields: \[userId\].*onDelete: Cascade\)/.test(m.body));
    expect(missing.map((m) => m.name)).toEqual([]);
  });

  it('userId가 없는 표는 회원 표까지 Cascade로 닿는다', () => {
    const reached = new Set(['User']);
    for (let grew = true; grew; ) {
      grew = false;
      for (const m of models) {
        const parents = [...m.body.matchAll(/^\s+\w+\s+(\w+)\??\s+@relation\(.*onDelete: Cascade\)/gm)].map((r) => r[1]);
        if (!reached.has(m.name) && parents.some((p) => reached.has(p))) {
          reached.add(m.name);
          grew = true;
        }
      }
    }
    expect(models.filter((m) => !reached.has(m.name)).map((m) => m.name)).toEqual([]);
  });
});
