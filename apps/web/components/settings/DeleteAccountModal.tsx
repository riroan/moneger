'use client';

import { FieldError, INPUT, LABEL } from '@/components/common';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/useAuthStore';
import { errorText } from '@/lib/client/error-text';
import { clearDeviceData } from '@/lib/client/session';
import { tellOtherTabs } from '@/lib/client/tab-sync';
import ConfirmModal from './ConfirmModal';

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
        throw new Error(errorText(data.error, '계정을 삭제하지 못했습니다'));
      }

      setAuth({ userId: null, userName: '', userEmail: '' });
      tellOtherTabs('signedOut');
      clearDeviceData();
      router.push('/login');
    } catch (error) {
      setDeleteError(errorText(error, '계정을 삭제하지 못했습니다'));
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleClose = () => {
    setDeletePassword('');
    setDeleteError('');
    onClose();
  };

  return (
    <ConfirmModal
      isOpen={isOpen}
      title="계정을 삭제할까요?"
      message={
        <>
          <p>모든 데이터가 영구적으로 삭제됩니다. 되돌릴 수 없습니다.</p>
          {hasPassword && (
            <div className="mt-5">
              <label htmlFor="delete-account-modal-1" className={LABEL}>
                비밀번호 확인
              </label>
              <input
                id="delete-account-modal-1"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => {
                  setDeletePassword(e.target.value);
                  setDeleteError('');
                }}
                aria-invalid={!!deleteError}
                className={INPUT}
                placeholder="비밀번호 입력"
              />
            </div>
          )}
          {deleteError && <FieldError>{deleteError}</FieldError>}
        </>
      }
      confirmText="계정 삭제"
      isLoading={isDeletingAccount}
      isDisabled={hasPassword && !deletePassword}
      onConfirm={handleDeleteAccount}
      onCancel={handleClose}
    />
  );
}
