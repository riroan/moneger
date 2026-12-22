import { Component, type ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { lazyClient } from '../lazy-client';

describe('lazyClient', () => {
  it('미리 받아 둔 조각은 첫 렌더에 바로 그린다', async () => {
    const load = jest.fn().mockResolvedValue({ default: ({ name }: { name: string }) => <p>{name}</p> });
    const Sheet = lazyClient<{ name: string }>(load);
    await Sheet.preload();
    render(<Sheet name="시트" />);
    expect(screen.getByText('시트')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('아직 없으면 fallback을 보이다가 받는 대로 바꾼다', async () => {
    const Chart = lazyClient(() => Promise.resolve({ default: () => <p>그래프</p> }), <p>자리</p>);
    render(<Chart />);
    expect(screen.getByText('자리')).toBeInTheDocument();
    expect(await screen.findByText('그래프')).toBeInTheDocument();
  });

  it('받지 못하면 오류 화면으로 넘긴다', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      render() {
        return this.state.failed ? <p>오류 화면</p> : this.props.children;
      }
    }
    const Broken = lazyClient<object>(() => Promise.reject(new Error('chunk')));
    render(
      <Boundary>
        <Broken />
      </Boundary>
    );
    expect(await screen.findByText('오류 화면')).toBeInTheDocument();
    log.mockRestore();
  });
});
