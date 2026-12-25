'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import { MdCheckCircle, MdClose, MdError, MdInfo, MdWarning } from 'react-icons/md';
import { useToast, ToastType, toastDurationMs, type ToastAction } from '@/contexts/ToastContext';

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

// 글자 기호(✓ ⚠ ℹ)는 기기에 따라 그림 문자로 바뀌어 보인다
const toastIcons: Record<ToastType, IconType> = {
  success: MdCheckCircle,
  error: MdError,
  warning: MdWarning,
  info: MdInfo,
};

interface ToastItemProps {
  id: string;
  message: string;
  detail?: string;
  type: ToastType;
  action?: ToastAction;
  onRemove: (id: string) => void;
}

function ToastItem({ id, message, detail, type, action, onRemove }: ToastItemProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const style = toastStyles[type];
  const Icon = toastIcons[type];

  useEffect(() => {
    // 마운트 후 애니메이션 시작
    const showTimer = setTimeout(() => setIsVisible(true), 10);

    // 유형별 노출 시간 뒤 사라지는 애니메이션 시작 (정보 2.5초, 오류·경고 4초)
    const hideTimer = setTimeout(() => {
      setIsLeaving(true);
    }, toastDurationMs(type, !!action, !!detail));

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [type, action, detail]);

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
        ${isVisible && !isLeaving ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}
      `}
      onTransitionEnd={handleAnimationEnd}
      // 오류만 즉시 끼어들어 읽는다. 저장 완료 같은 정보는 하던 안내를 끊지 않게 polite.
      role={type === 'error' ? 'alert' : 'status'}
    >
      <Icon aria-hidden className={`shrink-0 text-xl ${style.icon}`} />
      {/* 한 줄에 다 들어가지 않으면 버튼이 문장 아래로 간다 — 큰글씨에서 '삭제했/습니다'로 끊겼다 */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
        <p className="text-sm text-text-primary [word-break:keep-all]">
          {message}
          {detail && <span className="mt-0.5 block tabular-nums text-text-secondary">{detail}</span>}
        </p>
        {action && (
          <button
            type="button"
            onClick={() => {
              if (isLeaving) return; // 사라지는 동안 두 번 눌러도 한 번만
              action.onClick(action.ids ?? []);
              setIsLeaving(true);
            }}
            className="-mx-2 -my-2 min-h-11 shrink-0 cursor-pointer px-2 text-sm font-semibold text-accent-blue hover:underline"
          >
            {action.label}
          </button>
        )}
      </div>
      <button
        onClick={() => {
          setIsLeaving(true);
        }}
        className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-text-muted transition-colors hover:text-text-secondary"
        aria-label="알림 닫기"
      >
        <MdClose aria-hidden className="text-lg" />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, removeToast } = useToast();
  const boxRef = useRef<HTMLDivElement>(null);
  const isShown = toasts.length > 0;

  // 넓은 화면의 시트는 가운데 떠 있어 저장 줄 높이가 창마다 다르다. 그 줄을 재서 위로 올린다 — 저장에 실패하면 알림이 '추가' 버튼을 덮어 다시 누를 수 없었다
  useLayoutEffect(() => {
    if (!isShown) return;
    const place = () => {
      const footer = window.innerWidth < 640 ? undefined : [...document.querySelectorAll('.sheet-footer')].at(-1);
      if (boxRef.current) boxRef.current.style.bottom = footer ? `${window.innerHeight - footer.getBoundingClientRect().top + 8}px` : '';
    };
    place();
    // 알림이 뜬 채로 창을 열고 닫는 동안에도
    const timer = setInterval(place, 200);
    return () => clearInterval(timer);
  }, [isShown]);

  if (!isShown) return null;

  return (
    // KRDS 토스트: 화면 중앙 하단. 모바일은 하단 탭 바(56px) 위로 올린다.
    // 모달(z-200) 위에 떠야 모달 안에서 난 오류도 보인다.
    <div ref={boxRef} className="toasts fixed bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] left-1/2 z-[300] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 lg:bottom-8">
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          id={toast.id}
          message={toast.message}
          detail={toast.detail}
          type={toast.type}
          action={toast.action}
          onRemove={removeToast}
        />
      ))}
    </div>
  );
}
