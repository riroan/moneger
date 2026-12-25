import { act, render, screen, waitFor } from '@testing-library/react';
import { clearApiCache, loadApi, peekApi, primeApi, refreshMountedApi, useApi, useOutdated } from '../api';

const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
const mockFetch = jest.fn();

function View({ url, keep }: { url: string | null; keep?: boolean }) {
  const { data, isLoading, isStale, error } = useApi<{ n: number }>(url, { keepPrevious: keep });
  return <p>{isLoading ? '로딩' : error && !data ? error : `${data?.n}${isStale ? ' 갱신 중' : ''}${error ? ' 실패' : ''}`}</p>;
}

beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch as unknown as typeof fetch;
  act(() => clearApiCache());
});

describe('useApi', () => {
  it('같은 주소를 보는 곳이 둘이어도 요청은 한 번', async () => {
    mockFetch.mockResolvedValue(ok({ n: 1 }));
    render(<><View url="/a" /><View url="/a" /></>);
    expect(await screen.findAllByText('1')).toHaveLength(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('다시 오면 지난 데이터를 바로 보여 주고 뒤에서 갱신한다', async () => {
    mockFetch.mockResolvedValueOnce(ok({ n: 1 })).mockResolvedValueOnce(ok({ n: 2 }));
    const { unmount } = render(<View url="/a" />);
    await screen.findByText('1');
    unmount();
    render(<View url="/a" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(await screen.findByText('2')).toBeInTheDocument();
  });

  it('지워진 것은 옛 값도 버린다', async () => {
    mockFetch.mockResolvedValueOnce(ok({ n: 1 })).mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ success: false, error: '그룹을 찾을 수 없습니다' }) });
    const { unmount } = render(<View url="/a" />);
    await screen.findByText('1');
    unmount();
    render(<View url="/a" />);
    expect(await screen.findByText('그룹을 찾을 수 없습니다')).toBeInTheDocument();
    expect(peekApi('/a')).toBeUndefined();
  });

  it('보고 있는 값을 새로 받지 못하면 알리고, 다시 받는 동안과 받은 뒤에는 거둔다', async () => {
    const Notice = () => <p>{useOutdated() ? '옛 값' : '최신'}</p>;
    mockFetch.mockResolvedValueOnce(ok({ n: 1 })).mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) }).mockResolvedValueOnce(ok({ n: 2 }));
    render(<><View url="/a" /><Notice /></>);
    await screen.findByText('1');
    expect(screen.getByText('최신')).toBeInTheDocument();
    await act(() => loadApi('/a', { force: true }));
    expect(screen.getByText('옛 값')).toBeInTheDocument();
    let done: Promise<void> = Promise.resolve();
    act(() => void (done = loadApi('/a', { force: true })));
    expect(screen.getByText('최신')).toBeInTheDocument();
    await act(() => done);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('실패는 0이나 빈 목록이 아니라 실패로 보인다. 이미 본 데이터는 지우지 않는다', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { unmount } = render(<View url="/a" />);
    expect(await screen.findByText('인터넷 연결을 확인해주세요')).toBeInTheDocument();
    unmount();

    primeApi('/b', { n: 5 });
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ success: false, error: '서버 오류' }) });
    render(<View url="/b" />);
    expect(await screen.findByText('5 실패')).toBeInTheDocument();
  });

  it('저장 뒤 강제로 받으면, 먼저 나간 요청의 늦은 답은 버린다', async () => {
    let answerOld: (v: unknown) => void = () => {};
    mockFetch
      .mockImplementationOnce(() => new Promise((resolve) => { answerOld = resolve; }))
      .mockResolvedValueOnce(ok({ n: 2 }));
    const old = loadApi('/a');
    await Promise.resolve();
    await loadApi('/a', { force: true });
    answerOld(ok({ n: 1 }));
    await old;
    expect(peekApi('/a')).toEqual({ n: 2 });
  });

  it('keepPrevious면 주소가 바뀌는 동안 앞 데이터를 남긴다', async () => {
    mockFetch.mockResolvedValueOnce(ok({ n: 1 })).mockResolvedValueOnce(ok({ n: 2 }));
    const { rerender } = render(<View url="/a" keep />);
    await screen.findByText('1');
    rerender(<View url="/b" keep />);
    expect(screen.getByText('1 갱신 중')).toBeInTheDocument();
    expect(await screen.findByText('2')).toBeInTheDocument();
  });

  it('내역이 바뀌면 보이는 것만 다시 받는다', async () => {
    mockFetch.mockResolvedValue(ok({ n: 1 }));
    const gone = render(<View url="/gone" />);
    await screen.findByText('1');
    gone.unmount();
    render(<View url="/here" />);
    await screen.findByText('1');
    mockFetch.mockClear();
    act(() => refreshMountedApi());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    expect((mockFetch as jest.Mock).mock.calls.map(([url]) => url)).toContain('/here');
  });
});
