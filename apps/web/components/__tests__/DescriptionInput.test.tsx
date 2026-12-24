import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DescriptionInput from '@/components/forms/DescriptionInput';

const usual = { ride: ['지하철', '택시', '버스'] };

function Form({ categoryId }: { categoryId: string }) {
  const [value, setValue] = useState('');
  return <DescriptionInput value={value} onChange={setValue} categoryId={categoryId} />;
}

const chips = () => screen.queryAllByRole('button').map((b) => b.textContent);

describe('내용 칸의 자주 적은 내용', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: usual }) });
  });

  it('고른 카테고리의 것만 나오고, 누르면 채우고 다시 누르면 비운다', async () => {
    render(<Form categoryId="ride" />);
    fireEvent.click(await screen.findByRole('button', { name: '택시' }));
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('택시');
    expect(chips()).toEqual(['지하철', '택시', '버스']);
    expect(screen.getByRole('button', { name: '택시' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: '택시' }));
    expect(input).toHaveValue('');
  });

  it('치는 동안에는 맞는 것만 남는다', async () => {
    render(<Form categoryId="ride" />);
    await screen.findByRole('button', { name: '택시' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '지ㅎ' } });
    expect(chips()).toEqual(['지하철']);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '심야 택시' } });
    expect(chips()).toEqual([]);
  });

  it('카테고리를 안 골랐거나 적은 적이 없으면 칸만 있다', async () => {
    render(<Form categoryId="" />);
    await screen.findByRole('textbox');
    expect(chips()).toEqual([]);
  });
});
