'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * 입력 칸 아래 오류 한 줄. 긴 시트에서 저장을 누르면 잘못된 칸이 화면 위로 지나가 있어
 * 왜 저장되지 않는지 알 수 없었다 — 새로 나온 오류 가운데 맨 위 것이 스스로 보이는 자리로 온다.
 * 화면 낭독기로 그 칸에 다시 들어가면 까닭도 읽도록, 바로 앞의 잘못된 칸과 잇는다.
 */
export default function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const ownId = useId();
  const errorId = id ?? ownId;

  useEffect(() => {
    const field = [...(ref.current?.parentElement?.querySelectorAll('[aria-invalid="true"]') ?? [])].at(-1);
    // 부르는 쪽에서 이미 이은 칸은 그대로 둔다
    if (!field || field.hasAttribute('aria-describedby')) return;
    field.setAttribute('aria-describedby', errorId);
    return () => field.removeAttribute('aria-describedby');
  }, [errorId]);

  useEffect(() => {
    const el = ref.current;
    const dialog = el?.closest('[role="dialog"]');
    if (!el || !dialog) return;
    const show = () => {
      if (dialog.querySelector('[data-field-error]') === el) el.scrollIntoView?.({ block: 'center' });
    };
    show();
    // 위 칸만 고치고 다시 저장을 누르면, 남은 오류는 화면 밖이라 단추가 먹통으로 보였다
    const onClick = (e: Event) => {
      if ((e.target as Element).closest('.sheet-footer')) setTimeout(show);
    };
    dialog.addEventListener('click', onClick);
    return () => dialog.removeEventListener('click', onClick);
  }, []);

  return (
    <p ref={ref} id={errorId} role="alert" data-field-error className="mt-1.5 text-xs text-accent-coral">
      {children}
    </p>
  );
}
