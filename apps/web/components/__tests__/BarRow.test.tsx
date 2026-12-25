import { render, screen } from '@testing-library/react';
import { BarRow, Meter, StatRows } from '@/components/common';

const fill = (container: HTMLElement) => container.querySelector<HTMLElement>('[aria-hidden] > span')!.style.width;

describe('Meter', () => {
  it('넘치면 가득, 조금이라도 있으면 점이라도 보인다', () => {
    expect(fill(render(<Meter value={140} />).container)).toBe('100%');
    expect(fill(render(<Meter value={0.2} />).container)).toBe('1%');
    expect(fill(render(<Meter value={0} />).container)).toBe('0%');
  });
});

describe('BarRow', () => {
  it('오른쪽 글자가 없으면 비율을 이름 옆에 붙인다', () => {
    render(<ul><BarRow name="식비" value="₩1,000" left="10%" bar={10} /></ul>);
    expect(screen.getByText('10%').parentElement).toHaveTextContent('식비 10%');
  });

  it('막대가 없는 줄에는 빈 막대도 그리지 않는다', () => {
    const { container } = render(<ul><BarRow name="식비" value="₩1,000" bar={null} /></ul>);
    expect(container.querySelector('[aria-hidden]')).toBeNull();
  });
});

describe('StatRows', () => {
  it('값 아래 글자는 금액과 다른 줄에 둔다', () => {
    render(<StatRows items={[{ label: '총 수입', value: '₩1,000', below: '작년과 비슷' }]} />);
    expect(screen.getByText('작년과 비슷')).toHaveClass('block');
  });
});
