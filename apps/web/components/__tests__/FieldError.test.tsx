import { render, screen } from '@testing-library/react';
import FieldError from '../common/FieldError';

const Form = ({ first, second }: { first?: string; second?: string }) => (
  <>
    <div>
      <input aria-label="이름" aria-invalid={!!first} />
      {first && <FieldError>{first}</FieldError>}
    </div>
    <div>
      <input aria-label="금액" aria-invalid={!!second} />
      {second && <FieldError>{second}</FieldError>}
    </div>
  </>
);

describe('FieldError', () => {
  it('잘못된 칸에 까닭을 잇고, 고치면 푼다', () => {
    const { rerender } = render(<Form first="이름을 입력해주세요" second="금액을 입력해주세요" />);
    expect(screen.getByLabelText('이름')).toHaveAccessibleDescription('이름을 입력해주세요');
    expect(screen.getByLabelText('금액')).toHaveAccessibleDescription('금액을 입력해주세요');

    rerender(<Form second="금액을 입력해주세요" />);
    expect(screen.getByLabelText('이름')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByLabelText('금액')).toHaveAccessibleDescription('금액을 입력해주세요');
  });

  it('부르는 쪽에서 이은 칸은 건드리지 않는다', () => {
    render(
      <div>
        <input aria-label="비밀번호" aria-invalid aria-describedby="hint" />
        <FieldError id="hint">8자 이상이어야 합니다</FieldError>
      </div>
    );
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('aria-describedby', 'hint');
  });
});
