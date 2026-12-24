import { isMissingChunk, shouldReload } from '../stale-build';

const chunkError = Object.assign(new Error('Failed to load chunk /_next/static/chunks/a.js'), { name: 'ChunkLoadError' });
const online = (value: boolean) => jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);

describe('배포 뒤 사라진 화면 조각', () => {
  beforeEach(() => {
    sessionStorage.clear();
    online(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('조각을 받지 못한 오류만 가린다 — 사파리는 이름 없이 문장으로 알린다', () => {
    expect(isMissingChunk(chunkError)).toBe(true);
    expect(isMissingChunk(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isMissingChunk(new TypeError("undefined is not an object (evaluating 'a.b')"))).toBe(false);
  });

  it('한 번 새로 연 뒤 1분 안에는 되풀이하지 않는다', () => {
    const now = 1_000_000;
    expect(shouldReload(chunkError, now)).toBe(true);
    sessionStorage.setItem('moneger.reloadedAt', String(now));
    expect(shouldReload(chunkError, now + 5_000)).toBe(false);
    expect(shouldReload(chunkError, now + 61_000)).toBe(true);
  });

  it('인터넷이 끊겼으면 새로 열지 않는다', () => {
    online(false);
    expect(shouldReload(chunkError)).toBe(false);
  });
});
