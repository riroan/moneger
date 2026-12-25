import { useEffect, type RefObject } from 'react';

/**
 * 적던 내용이 있으면 바깥(어두운 배경)을 눌러도 시트를 닫지 않는다.
 * 폰에서는 키보드를 내리려고 바깥을 누르는데, 그때마다 시트가 닫혀 입력이 사라졌다.
 * 대신 키보드만 내리고 시트를 살짝 움직여 '아직 여기 있다'고 알린다. X·취소·뒤로 가기는 그대로 닫는다.
 *
 * 배경은 시트의 부모 요소다. React가 click을 받기 전에 배경에서 막는다.
 */
export function useKeepInput(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const sheet = ref.current;
    const backdrop = sheet?.parentElement;
    if (!active || !sheet || !backdrop) return;

    let touched = false;
    const onInput = () => {
      touched = true;
    };
    // 글자를 치지 않고 고르거나(색·아이콘·날짜·최근 기록) 눌러 채우는 칸. 보기만 바꾸는 버튼(data-view)은 아니다
    const onPick = (e: MouseEvent) => {
      if ((e.target as Element).closest('[role=option], [data-fill], [aria-pressed]:not([data-view])')) touched = true;
    };
    const onBackdrop = (e: MouseEvent) => {
      if (!touched || e.target !== backdrop) return;
      e.stopPropagation();
      sheet.focus({ preventScroll: true });
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      sheet.animate?.([{ transform: 'none' }, { transform: 'translateY(-8px)' }, { transform: 'none' }], {
        duration: 200,
        easing: 'ease-out',
      });
    };

    sheet.addEventListener('input', onInput);
    sheet.addEventListener('click', onPick, true);
    backdrop.addEventListener('click', onBackdrop);
    return () => {
      sheet.removeEventListener('input', onInput);
      sheet.removeEventListener('click', onPick, true);
      backdrop.removeEventListener('click', onBackdrop);
    };
  }, [ref, active]);
}
