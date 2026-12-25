import { useRef } from 'react';
import { act, render } from '@testing-library/react';
import { pushDialogLayer } from '@/lib/client/dialog-layers';
import { useDialogFocus } from '../useDialogFocus';

function Dialog() {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  return <div ref={ref} role="dialog" tabIndex={-1} />;
}

function Page({ hasRow = true, isOpen = false }: { hasRow?: boolean; isOpen?: boolean }) {
  return (
    <>
      <main tabIndex={-1}>{hasRow && <button>줄</button>}</main>
      {isOpen && <Dialog />}
    </>
  );
}

const frame = () => act(async () => void (await new Promise((resolve) => requestAnimationFrame(resolve))));

describe('창을 닫은 뒤의 초점', () => {
  it('연 버튼으로 돌아간다', async () => {
    const { rerender, getByText } = render(<Page />);
    getByText('줄').focus();
    rerender(<Page isOpen />);
    await frame();
    rerender(<Page />);
    expect(getByText('줄')).toHaveFocus();
  });

  it('지워서 연 버튼이 사라졌으면 본문으로 간다', async () => {
    const { rerender, getByText, getByRole } = render(<Page />);
    getByText('줄').focus();
    rerender(<Page isOpen />);
    await frame();
    rerender(<Page isOpen hasRow={false} />);
    rerender(<Page hasRow={false} />);
    expect(getByRole('main')).toHaveFocus();
  });

  it('본문의 빈 곳을 눌러 목록을 닫아도 연 버튼으로 돌아간다', async () => {
    const { getByText, getByRole } = render(<Page />);
    getByText('줄').focus();
    const pop = pushDialogLayer(() => {});
    getByRole('main').focus();
    pop();
    await frame();
    expect(getByText('줄')).toHaveFocus();
  });
});
