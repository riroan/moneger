'use client';

import { useCallback } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { errorText, OFFLINE_ERROR } from '@/lib/client/error-text';
import { postOnce } from '@/lib/client/post-once';
import { tellOtherTabs } from '@/lib/client/tab-sync';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';

/**
 * 저장·수정·삭제 요청. 성공이면 true, 실패하면 이유를 알림으로 띄우고 false.
 * done: 화면에서 사라져 버려 됐는지 알기 어려운 일(삭제)의 알림.
 * 전에는 실패를 콘솔에만 남기고 시트를 닫아, 저장되지 않은 저축을 저장된 줄 알 수 있었다.
 */
export function useMutate() {
  const { showToast } = useToast();

  return useCallback(
    async (url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: unknown, failure: string, done?: string): Promise<boolean> => {
      try {
        const res =
          method === 'POST'
            ? await postOnce(url, body)
            : await fetch(url, {
                method,
                signal: withTimeLimit(SAVE_LIMIT_MS),
                ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
              });
        if (res.ok) {
          tellOtherTabs('changed');
          if (done) showToast(done, 'success');
          return true;
        }
        const json = await res.json().catch(() => null);
        showToast(errorText(json?.error, failure), 'error');
      } catch (error) {
        showToast(errorText(error, OFFLINE_ERROR), 'error');
      }
      return false;
    },
    [showToast]
  );
}
