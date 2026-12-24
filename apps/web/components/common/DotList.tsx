import type { ReactNode } from 'react';

/**
 * 줄 아래 작은 정보들을 가운뎃점으로 잇는다: '2년 남음 · 연 1.7%'. 비어 있는 것은 건너뛴다.
 * 점은 칸 왼쪽 바깥에 두고 넘친 만큼 가린다 — 줄이 어디서 바뀌어도 맨 앞에 점이 오지 않는다.
 */
export default function DotList({ items }: { items: ReactNode[] }) {
  return (
    <span className="block overflow-hidden">
      <span className="-ml-3 flex flex-wrap">
        {items.filter(Boolean).map((item, index) => (
          <span key={index} className="relative min-w-0 pl-3 [overflow-wrap:anywhere] before:absolute before:left-0 before:w-3 before:text-center before:content-['·']">
            {item}
          </span>
        ))}
      </span>
    </span>
  );
}
