'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { onDialogOpen } from '@/lib/client/dialog-layers';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

/** KRDS 스낵바: 메시지와 직접 관련된 행동 하나(되돌리기 등). 텍스트 버튼 1개만 */
export interface ToastAction {
  label: string;
  onClick: (ids: string[]) => void;
  /** 놓쳐도 다른 길이 있는 지름길. 되돌리기와 달리 새 알림·새 창에 자리를 내준다 */
  isShortcut?: boolean;
  /** 되돌릴 것. 앞의 되돌리기가 아직 떠 있으면 하나로 합쳐 함께 넘긴다 */
  ids?: string[];
  /** 합쳤을 때의 말('내역 3건을 삭제했습니다') */
  together?: (count: number) => string;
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
  shownAt: number;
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

/** 이만큼 지난 완료 알림은 새 창이 열리면 거둔다. 창과 함께 띄운 알림('적던 내용을 불러왔습니다')은 남는다 */
const READ_MS = 500;

/** 이때가 아니면 다시 할 수 없는 것(되돌리기)이 달린 알림 */
const isLastChance = (toast: Toast) => !!toast.action && !toast.action.isShortcut;

/** 잇달아 지우면 '되돌리기'가 지운 수만큼 쌓여 화면 절반과 다음 확인 창의 버튼을 덮었다 */
function mergeInto(waiting: Toast[], next: Toast): Toast[] {
  const action = next.action;
  const before = action?.ids && waiting.find((toast) => toast.action?.ids);
  if (!action?.ids || !before?.action?.ids) return [...waiting, next];
  const ids = [...before.action.ids, ...action.ids];
  return [
    ...waiting.filter((toast) => toast !== before),
    { ...next, message: action.together?.(ids.length) ?? next.message, action: { ...action, ids } },
  ];
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  // '추가했습니다'를 읽고 바로 다른 시트를 열면 그 시트의 칸을 가렸다
  useEffect(
    () =>
      onDialogOpen(() =>
        setToasts((prev) => {
          const kept = prev.filter((t) => isLastChance(t) || t.type === 'error' || t.type === 'warning' || Date.now() - t.shownAt < READ_MS);
          return kept.length === prev.length ? prev : kept;
        })
      ),
    []
  );

  const showToast = useCallback((message: string, type: ToastType = 'info', options?: ToastOptions) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newToast: Toast = { id, message, type, ...options, shownAt: Date.now() };

    // 새 알림이 앞 알림을 갈아 끼운다 — 두 장이 쌓이면 작은 화면의 3분의 1을 덮었다. 되돌리기가 있는 것만 제 시간을 채운다
    setToasts((prev) => mergeInto(prev.filter(isLastChance), newToast));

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
