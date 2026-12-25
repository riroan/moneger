'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { errorText } from '@/lib/client/error-text';
import { isOutdatedError } from '@/lib/client/post-once';
import { refreshThisTab } from '@/lib/client/tab-sync';
import { useCategoryStore } from '@/stores';

/**
 * 창의 저장. 실패한 이유는 error로 돌려 버튼 줄 위에 남긴다(Sheet의 error) —
 * 알림은 몇 초 뒤 사라지고 폰에서는 키보드에 가려, 저장된 줄 알 수 있었다.
 * 기다리다 창을 닫았으면 남길 곳이 없으므로 알림으로 띄운다.
 * 됐으면 onClose로 제 창을 닫는다. 창 밖에서 닫으면 기다리는 사이 닫고 새로 연 창이 닫혀, 거기 적던 것이 사라졌다.
 */
export function useSave(onClose?: () => void) {
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const isOpen = useRef(true);
  // 다른 기기에서 지웠거나 만든 것이라 뒤의 목록이 옛것이다. 바로 새로 받으면 창이 이유와 함께 사라지므로 닫을 때 받는다
  const isBehind = useRef(false);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  }, [onClose]);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      if (isBehind.current) refreshThisTab();
      isBehind.current = false;
    };
  }, []);

  /** run이 던지면 실패다. 됐으면 true. failure는 이유를 모를 때의 안내 — 무엇을 하지 못했는지 밝힌다. done은 됐을 때의 알림 — 추가한 줄은 목록 아래에 들어가 안 보일 수 있다 */
  const save = useCallback(
    async (run: () => Promise<unknown>, failure: string, done?: string): Promise<boolean> => {
      setIsSaving(true);
      setError('');
      try {
        await run();
        if (isOpen.current) latestClose.current?.();
        if (done) showToast(done, 'success');
        return true;
      } catch (e) {
        const reason = errorText(e, failure);
        if (isOpen.current) {
          setError(reason);
          isBehind.current = isOutdatedError(e);
          // 지운 카테고리를 골랐으면 이 창에서 다른 것을 고를 수 있게
          if (isOutdatedError(e)) void useCategoryStore.getState().refreshCategories();
        } else {
          showToast(reason, 'error');
          if (isOutdatedError(e)) refreshThisTab();
        }
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [showToast]
  );

  return { isSaving, error, setError, save };
}
