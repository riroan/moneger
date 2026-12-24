import { render, screen } from '@testing-library/react';
import FieldError from '@/components/common/FieldError';

describe('FieldError', () => {
  it('여러 칸이 함께 잘못되면 맨 위 오류로만 올라간다', () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.textContent ?? '');
    };
    render(
      <div role="dialog">
        <FieldError>금액을 입력해주세요</FieldError>
        <FieldError>내용을 입력해주세요</FieldError>
      </div>
    );
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(scrolled).toEqual(['금액을 입력해주세요']);
  });
});
