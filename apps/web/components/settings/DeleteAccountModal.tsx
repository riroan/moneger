'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDialogFocus, useEscapeKey } from '@/hooks';
import { useAuthStore } from '@/stores/useAuthStore';
import { errorText } from '@/lib/client/error-text';
import { clearDeviceData } from '@/lib/client/session';

interface DeleteAccountModalProps {
  isOpen: boolean;
  userId: string;
  onClose: () => void;
}

export default function DeleteAccountModal({ isOpen, userId, onClose }: DeleteAccountModalProps) {
  const router = useRouter();
  const { setAuth, hasPassword } = useAuthStore();
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEscapeKey(isOpen, onClose);

  const handleDeleteAccount = async () => {
    if (!userId) return;

    if (hasPassword && !deletePassword) {
      setDeleteError('비밀번호를 입력해주세요');
      return;
    }

    setIsDeletingAccount(true);
    setDeleteError('');

    try {
      const response = await fetch('/api/auth/delete', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          password: deletePassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(errorText(data.error, '계정 삭제에 실패했습니다'));
      }

      setAuth({ userId: null, userName: '', userEmail: '' });
      clearDeviceData();
      router.push('/login');
    } catch (error) {
      setDeleteError(errorText(error, '계정 삭제에 실패했습니다'));
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleClose = () => {
    setDeletePassword('');
    setDeleteError('');
    onClose();
  };

  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, isOpen, isOpen);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-[300] animate-[fadeIn_0.2s_ease-out]"
      onClick={handleClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="계정 삭제"
        className="outline-none bg-bg-card border border-accent-coral/50 rounded-[20px] w-full max-w-md animate-[fadeIn_0.2s_ease-out] p-5 sm:p-6 m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-bold text-accent-coral">계정을 삭제할까요?</h2>
          <button aria-label="닫기"
            type="button"
            onClick={handleClose}
            className="text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>
        <p className="mb-6 text-sm leading-6 text-text-secondary [word-break:keep-all]">
          모든 데이터가 영구적으로 삭제됩니다. 되돌릴 수 없습니다.
        </p>

        {hasPassword && (
        <div className="mb-5">
          <label htmlFor="delete-account-modal-1" className="block text-sm text-text-muted mb-2">
            비밀번호 확인
          </label>
          <input id="delete-account-modal-1"
            type="password"
            value={deletePassword}
            onChange={(e) => {
              setDeletePassword(e.target.value);
              setDeleteError('');
            }}
            className="w-full bg-bg-secondary border border-[var(--border)] rounded-[10px] text-base text-text-primary focus:outline-none focus:border-accent-coral transition-colors py-3 px-3.5"
            placeholder="비밀번호를 입력해주세요"
          />
          {deleteError && (
            <p className="text-accent-coral text-sm mt-2">{deleteError}</p>
          )}
        </div>
        )}
        {!hasPassword && deleteError && <p className="text-accent-coral text-sm mb-5">{deleteError}</p>}

        <div className="flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
            disabled={isDeletingAccount}
          >
            취소
          </button>
          <button
            onClick={handleDeleteAccount}
            disabled={isDeletingAccount || (hasPassword && !deletePassword)}
            className="flex-1 bg-accent-coral text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            {isDeletingAccount ? '삭제 중...' : '계정 삭제'}
          </button>
        </div>
      </div>
    </div>
  );
}
