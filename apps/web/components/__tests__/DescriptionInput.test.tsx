import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Category } from '@/types';
import DescriptionInput from '@/components/forms/DescriptionInput';

const usual = { ride: ['지하철', '택시', '버스'], cafe: ['아이스티', '스타벅스'] };

function Form({ categoryId }: { categoryId: string }) {
  const [value, setValue] = useState('');
  return <DescriptionInput value={value} onChange={setValue} categoryId={categoryId} />;
}

const chips = () => screen.queryAllByRole('button').map((b) => b.textContent);

const category = (id: string, name: string) => ({ id, name, type: 'EXPENSE' }) as Category;

function FreeForm() {
  const [value, setValue] = useState('');
  const [picked, setPicked] = useState('');
  return (
    <>
      <DescriptionInput value={value} onChange={setValue} categoryId={picked} categories={[category('ride', '교통비'), category('cafe', '카페')]} onCategory={setPicked} />
      <output>{picked}</output>
    </>
  );
}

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

  it('카테고리를 고르기 전에 치면 카테고리와 함께 찾아 주고, 누르면 둘 다 채운다', async () => {
    render(<FreeForm />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(chips()).toEqual([]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '택' } });
    fireEvent.click(await screen.findByRole('button', { name: /택시.*교통비/ }));
    expect(screen.getByRole('textbox')).toHaveValue('택시');
    expect(screen.getByRole('status')).toHaveTextContent('ride');
    // 카테고리가 정해졌으니 이제 그 카테고리의 것들이 나온다
    expect(chips()).toEqual(['지하철', '택시', '버스']);
  });

  it('앞에서부터 맞는 것이 먼저 나온다', async () => {
    render(<FreeForm />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '스' } });
    await screen.findByRole('button', { name: /스타벅스/ });
    expect(chips()).toEqual(['스타벅스카페', '아이스티카페', '버스교통비']);
  });
});
