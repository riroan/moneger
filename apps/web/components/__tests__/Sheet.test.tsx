import { fireEvent, render, screen } from '@testing-library/react';
import { Sheet } from '@/components/common';

const touch = (matches: boolean) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches, addEventListener: jest.fn(), removeEventListener: jest.fn() });
};

describe('시트에서 Enter', () => {
  const save = jest.fn();
  const cancel = jest.fn();
  beforeEach(() => jest.clearAllMocks());

  const open = (onSubmit?: () => void) => {
    render(
      <Sheet
        title="추가"
        onClose={jest.fn()}
        onSubmit={onSubmit}
        footer={
          <>
            <button type="button" onClick={cancel}>취소</button>
            <button type="button" onClick={save}>저장</button>
          </>
        }
      >
        <input aria-label="이름" enterKeyHint="done" />
        <input aria-label="고르기" type="checkbox" />
        <input aria-label="찾기" onKeyDown={(e) => e.preventDefault()} />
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

  it('폰에서는 저장하지 않는다', () => {
    touch(true);
    fireEvent.keyDown(open(), { key: 'Enter' });
    expect(save).not.toHaveBeenCalled();
  });

  it('PC에서는 저장한다', () => {
    touch(false);
    const input = open();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(save).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
  });

  it('한글 조합 중이거나, 누르고 있거나, 목록에서 고르는 Enter로는 저장하지 않는다', () => {
    touch(false);
    const input = open();
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Enter', repeat: true });
    fireEvent.keyDown(screen.getByLabelText('찾기'), { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('고르기'), { key: 'Enter' });
    expect(save).not.toHaveBeenCalled();
  });

  it('폼인 시트는 폼에 맡긴다', () => {
    touch(false);
    fireEvent.keyDown(open(jest.fn()), { key: 'Enter' });
    expect(save).not.toHaveBeenCalled();
  });
});
