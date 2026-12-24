'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

/** KRDS 스낵바: 메시지와 직접 관련된 행동 하나(되돌리기 등). 텍스트 버튼 1개만 */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastOptions {
  action?: ToastAction;
  detail?: string;
}

interface Toast {
  id: string;
  message: string;
  /** 둘째 줄. 메시지로 끝나지 않는, 바로 알면 좋은 것 하나 */
  detail?: string;
  type: ToastType;
  action?: ToastAction;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => void;
  removeToast: (id: string) => void;
}

/**
 * 토스트 노출 시간(KRDS 토스트): 정보형 2–3초, 주의·경고형 3–4초.
 * 오류는 읽고 대응할 시간이 더 필요하다.
 */
export function toastDurationMs(type: ToastType, hasAction = false, hasDetail = false): number {
  // 행동 버튼이 있으면 읽고 누를 시간까지 필요하다(되돌리기)
  if (hasAction) return 6000;
  return type === 'error' || type === 'warning' || hasDetail ? 4000 : 2500;
}

/** 퇴장 애니메이션(300ms)이 끝나기 전에 지우지 않도록 두는 여유 */
const REMOVE_GRACE_MS = 600;

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info', options?: ToastOptions) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newToast: Toast = { id, message, type, ...options };

    setToasts((prev) => [...prev, newToast]);

    // 보통은 ToastItem이 퇴장 애니메이션 끝에 지운다. 탭이 백그라운드라 transitionend가 안 오는 경우의 안전장치.
    setTimeout(() => {
      removeToast(id);
    }, toastDurationMs(type, !!options?.action, !!options?.detail) + REMOVE_GRACE_MS);
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ toasts, showToast, removeToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
