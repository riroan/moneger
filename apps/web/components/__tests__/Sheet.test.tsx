import { fireEvent, render, screen } from '@testing-library/react';
import { Sheet } from '@/components/common';

const touch = (matches: boolean) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches, addEventListener: jest.fn(), removeEventListener: jest.fn() });
};

describe('시트에서 키보드의 완료', () => {
  const open = (onSubmit?: () => void) => {
    render(
      <Sheet title="추가" onClose={jest.fn()} onSubmit={onSubmit} footer={<button type="button">저장</button>}>
        <input aria-label="이름" enterKeyHint="done" />
      </Sheet>
    );
    const input = screen.getByLabelText('이름');
    input.focus();
    return input;
  };

  it('폰에서는 키보드를 내린다', () => {
    touch(true);
    const input = open();
    fireEvent.keyDown(input, { key: 'a' });
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).not.toHaveFocus();
  });

  it('PC와 폼인 시트는 그대로 둔다', () => {
    touch(false);
    const input = open();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveFocus();
  });
});
