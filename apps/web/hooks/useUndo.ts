'use client';

import { useCallback } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { errorText } from '@/lib/client/error-text';
import { isRefusedError } from '@/lib/client/post-once';

/**
 * 알림의 '되돌리기'가 하는 일. `run`은 되돌리고 새로 받은 뒤 알릴 말을 준다.
 * 신호가 끊겨 실패하면 '다시 시도'를 붙인다 — 지운 것을 되살릴 길은 이 알림뿐인데, 지하철에서 한 번 실패하면 버튼이 사라졌다.
 * 서버가 거절한 것(10분이 지났다)은 다시 눌러도 같으므로 붙이지 않는다. 다시 불리면 `run`은 남은 일만 한다.
 */
export function useUndo() {
  const { showToast } = useToast();
  return useCallback(
    (run: () => Promise<string>): Promise<void> => {
      const attempt = async () => {
        try {
          showToast(await run(), 'success');
        } catch (error) {
          const retry = { label: '다시 시도', onClick: () => void attempt() };
          showToast(errorText(error, '되돌리지 못했습니다'), 'error', { action: isRefusedError(error) ? undefined : retry });
        }
      };
      return attempt();
    },
    [showToast]
  );
}
