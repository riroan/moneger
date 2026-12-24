import { act, fireEvent, render, screen } from '@testing-library/react';
import PullToRefresh from '../PullToRefresh';

const scrollTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  fireEvent.scroll(window);
};
const setStandalone = (value: boolean | undefined) =>
  Object.defineProperty(navigator, 'standalone', { value, configurable: true });

describe('PullToRefresh (설치한 iPhone 앱)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    scrollTo(0);
    setStandalone(undefined);
  });

  it('충분히 당겼다 놓으면 한 번 새로 받는다', async () => {
    setStandalone(true);
    const onRefresh = jest.fn().mockResolvedValue(undefined);
    render(<PullToRefresh onRefresh={onRefresh} />);

    fireEvent.touchStart(window);
    scrollTo(-40);
    expect(screen.queryByText('놓으면 새로고침')).not.toBeInTheDocument();
    scrollTo(-90);
    expect(screen.getByText('놓으면 새로고침')).toBeInTheDocument();

    fireEvent.touchEnd(window);
    scrollTo(-30); // 제자리로 돌아가는 동안
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('새로고침 중…')).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(700));
    expect(screen.queryByText('새로고침 중…')).not.toBeInTheDocument();
  });

  it('당겼다가 되돌리면 하지 않는다', () => {
    setStandalone(true);
    const onRefresh = jest.fn().mockResolvedValue(undefined);
    render(<PullToRefresh onRefresh={onRefresh} />);
    fireEvent.touchStart(window);
    scrollTo(-90);
    scrollTo(-10);
    fireEvent.touchEnd(window);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('브라우저에서는 브라우저의 것을 쓴다', () => {
    const onRefresh = jest.fn().mockResolvedValue(undefined);
    render(<PullToRefresh onRefresh={onRefresh} />);
    fireEvent.touchStart(window);
    scrollTo(-90);
    fireEvent.touchEnd(window);
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
