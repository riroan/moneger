import type { ReactNode } from 'react';

/** 화면 제목. 좁은 화면의 제목은 머리글(Header)이 보이므로 넓은 화면에서만 */
export const PAGE_TITLE = 'mr-auto hidden shrink-0 text-2xl font-bold tracking-tight text-text-primary lg:block';

/**
 * 본문 맨 위 줄: 왼쪽에 화면 제목, 오른쪽에 그 화면의 달·기간·탭.
 * 모든 화면이 같은 높이에서 시작하도록 여기 하나만 쓴다. 조절할 것이 없는 화면은 좁은 폭에서 줄도 없다.
 */
export default function PageBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={`mb-4 flex-wrap items-center gap-2 lg:flex lg:min-h-14 ${children ? 'flex' : 'hidden'}`}>
      <h1 className={PAGE_TITLE}>{title}</h1>
      {children}
    </div>
  );
}
