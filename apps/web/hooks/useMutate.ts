'use client';

import { useCallback, useState } from 'react';
import { useToast, type ToastAction } from '@/contexts/ToastContext';
import { errorText } from '@/lib/client/error-text';
import { isRefusedError, send, unwrap } from '@/lib/client/post-once';

interface MutateOptions<T> {
  /** 이유를 모를 때의 안내 */
  failure: string;
  /** 됐을 때의 알림 */
  done: string;
  /** 알림 둘째 줄. 답을 보고 정한다 */
  detail?: (saved: T) => string | undefined;
  /** 알림에 붙일 버튼(되돌리기) */
  action?: ToastAction;
  /** 이어서 새로 받기. 다 받을 때까지 버튼을 잠근다 */
  reload: () => Promise<unknown>;
}

/**
 * 창을 열지 않고 누르면 바로 저장되는 것(일시정지·대표 설정·목표 연결). 결과는 알림으로 말한다.
 * pending은 답을 기다리는 주소 — 그 버튼을 잠근다. 신호가 약하면 눌러도 아무 일이 없는 것 같아 거듭 눌렀다.
 */
export function useMutate() {
  const { showToast } = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const mutate = useCallback(
    async <T = unknown>(url: string, method: 'POST' | 'PUT' | 'PATCH', body: unknown, { failure, done, detail, action, reload }: MutateOptions<T>): Promise<void> => {
      setPending(url);
      try {
        const saved = await unwrap<T>(await send(url, method, body));
        showToast(done, 'success', { detail: detail?.(saved), action });
        await reload();
      } catch (error) {
        showToast(errorText(error, failure), 'error');
        // 화면이 뒤처져 거절된 것이다(이미 지웠거나 건너뛰었다)
        if (isRefusedError(error)) await reload();
      } finally {
        setPending(null);
      }
    },
    [showToast]
  );

  return { mutate, pending };
}
