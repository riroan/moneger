import { act, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import ConfirmModal from '@/components/settings/ConfirmModal';

const open = (onConfirm: () => Promise<void>) =>
  render(<ConfirmModal title="대출을 삭제할까요?" message="순자산 계산에서 빠집니다." failure="대출을 삭제하지 못했습니다" onConfirm={onConfirm} onCancel={jest.fn()} />, { wrapper: ToastProvider });
const press = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: '삭제' })); });

describe('ConfirmModal', () => {
  it('지우지 못하면 창을 그대로 두고 이유를 보인다', async () => {
    open(() => Promise.reject(new Error('Internal server error')));
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent('대출을 삭제하지 못했습니다');
    expect(screen.getByRole('button', { name: '삭제' })).toBeEnabled();
  });

  it('기다리는 동안에는 두 번 누를 수 없다', async () => {
    const onConfirm = jest.fn(() => new Promise<void>(() => {}));
    open(onConfirm);
    await press();
    fireEvent.click(screen.getByRole('button', { name: '처리 중…' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
