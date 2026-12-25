import { existsSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { pageMeta } from '../page-meta';

const APP = path.join(process.cwd(), 'app');

/** page.tsx가 있는 폴더들. 홈(/)은 소개 화면을 겸해 기본 이름을 쓴다 */
function routes(dir = APP): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (!statSync(full).isDirectory() || name === 'api') return [];
    return [...(existsSync(path.join(full, 'page.tsx')) ? [full] : []), ...routes(full)];
  });
}

describe('화면 이름', () => {
  it('머리글과 같은 이름으로 짓는다', () => {
    expect(pageMeta('/assets/year')).toEqual({ title: '연간 자산 - Moneger' });
  });

  it('새 화면을 만들면 이름도 붙인다', async () => {
    const titles = await Promise.all(
      routes()
        .filter((dir) => !dir.includes('['))
        .map(async (dir) => {
          const file = existsSync(path.join(dir, 'layout.tsx')) ? 'layout.tsx' : 'page.tsx';
          const { metadata } = await import(path.join(dir, file));
          return [path.relative(APP, dir), metadata?.title];
        })
    );
    for (const [route, title] of titles) expect(`${route}: ${title}`).toMatch(/: .+ - Moneger$/);
    expect(new Set(titles.map(([, title]) => title)).size).toBe(titles.length);
  });
});
