import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useKeepInput } from '../useKeepInput';

function Sheet({ onClose, active = true }: { onClose: () => void; active?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInput(ref, active);
  return (
    <div data-testid="backdrop" onClick={onClose}>
      <div ref={ref} role="dialog" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <input aria-label="내용" />
        <button type="button" data-fill>
          +1만
        </button>
        <button type="button" aria-pressed={false}>
          파란색
        </button>
        <button type="button" data-view aria-pressed={false}>
          수입
        </button>
        <button type="button" onClick={onClose}>
          취소
        </button>
      </div>
    </div>
  );
}

describe('useKeepInput', () => {
  it('적은 것이 없으면 바깥을 눌러 닫는다', () => {
    const onClose = jest.fn();
    render(<Sheet onClose={onClose} />);
    fireEvent.click(screen.getByTestId('backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('글자를 쳤거나 눌러 채웠으면 바깥을 눌러도 닫지 않고, 취소는 닫는다', () => {
    const onClose = jest.fn();
    render(<Sheet onClose={onClose} />);
    fireEvent.input(screen.getByLabelText('내용'), { target: { value: '커피' } });
    screen.getByLabelText('내용').focus();
    fireEvent.click(screen.getByTestId('backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveFocus();
    fireEvent.click(screen.getByText('취소'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(['+1만', '파란색'])('눌러 채우거나 고르는 버튼(%s)도 입력으로 본다', (name) => {
    const onClose = jest.fn();
    render(<Sheet onClose={onClose} />);
    fireEvent.click(screen.getByText(name));
    fireEvent.click(screen.getByTestId('backdrop'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('보기만 바꾸는 버튼은 입력이 아니다', () => {
    const onClose = jest.fn();
    render(<Sheet onClose={onClose} />);
    fireEvent.click(screen.getByText('수입'));
    fireEvent.click(screen.getByTestId('backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('꺼 두면 늘 닫는다', () => {
    const onClose = jest.fn();
    render(<Sheet onClose={onClose} active={false} />);
    fireEvent.input(screen.getByLabelText('내용'), { target: { value: '커피' } });
    fireEvent.click(screen.getByTestId('backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
