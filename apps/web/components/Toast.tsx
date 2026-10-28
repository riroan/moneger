'use client';

import React, { useEffect, useState } from 'react';
import { useToast, ToastType } from '@/contexts/ToastContext';

// Tailwind `dark:`는 OS 설정을 따라 앱의 data-theme 토글을 무시하므로 토큰만 쓴다.
const toastStyles: Record<ToastType, { border: string; icon: string }> = {
  success: {
    border: 'border-l-accent-mint',
    icon: 'text-accent-mint',
  },
  error: {
    border: 'border-l-accent-coral',
    icon: 'text-accent-coral',
  },
  warning: {
    border: 'border-l-accent-yellow',
    icon: 'text-accent-yellow',
  },
  info: {
    border: 'border-l-accent-blue',
    icon: 'text-accent-blue',
  },
};

const toastIcons: Record<ToastType, string> = {
  success: '✓',
  error: '✕',
  warning: '⚠',
  info: 'ℹ',
};

interface ToastItemProps {
  id: string;
  message: string;
  type: ToastType;
  onRemove: (id: string) => void;
}

function ToastItem({ id, message, type, onRemove }: ToastItemProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const style = toastStyles[type];

  useEffect(() => {
    // 마운트 후 애니메이션 시작
    const showTimer = setTimeout(() => setIsVisible(true), 10);

    // 2.5초 후 사라지는 애니메이션 시작
    const hideTimer = setTimeout(() => {
      setIsLeaving(true);
    }, 2500);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  const handleAnimationEnd = () => {
    if (isLeaving) {
      onRemove(id);
    }
  };

  return (
    <div
      className={`
        flex items-center gap-3 px-4 py-3 rounded-lg bg-bg-card border border-[var(--border)] border-l-4 shadow-lg
        ${style.border}
        transform transition-all duration-300 ease-out
        ${isVisible && !isLeaving ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'}
      `}
      onTransitionEnd={handleAnimationEnd}
      role="alert"
    >
      <span className={`text-lg ${style.icon}`}>{toastIcons[type]}</span>
      <p className="text-sm text-text-primary">{message}</p>
      <button
        onClick={() => {
          setIsLeaving(true);
        }}
        className="ml-auto text-text-muted hover:text-text-secondary transition-colors"
        aria-label="닫기"
      >
        ✕
      </button>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      style={{
        top: 'max(1rem, calc(env(safe-area-inset-top) + 0.5rem))',
        right: 'max(1rem, env(safe-area-inset-right))',
      }}
      className="fixed z-50 flex flex-col gap-2 max-w-sm"
    >
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          id={toast.id}
          message={toast.message}
          type={toast.type}
          onRemove={removeToast}
        />
      ))}
    </div>
  );
}
