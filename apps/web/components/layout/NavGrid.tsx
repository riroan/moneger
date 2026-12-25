'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { enterByMenu } from '@/hooks/useFilterHandlers';
import type { Feature } from '@/lib/entitlements';
import { visibleSections } from './nav';

interface NavGridProps {
  features?: Feature[];
  onPick: () => void;
}

/** 모든 화면을 묶음별 두 칸으로 — 폰의 '전체' 시트와 넓은 화면의 프로필 메뉴가 같은 것을 쓴다 */
export default function NavGrid({ features, onPick }: NavGridProps) {
  const pathname = usePathname();

  return visibleSections(features).map((section) => (
    <section key={section.title} className="mt-2 border-t border-[var(--border)] pt-2">
      <h2 className="mb-1 px-2 text-xs font-medium text-text-muted">{section.title}</h2>
      <ul className="grid grid-cols-2 gap-x-2">
        {section.items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => {
                  enterByMenu(item.href);
                  onPick();
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[12px] px-2 text-base font-medium transition-colors lg:min-h-9 lg:gap-2 lg:text-sm ${
                  active
                    ? 'bg-accent-blue/15 text-accent-blue'
                    : 'text-text-primary hover:bg-bg-card-hover active:bg-bg-card-hover'
                }`}
              >
                <item.icon aria-hidden className={`shrink-0 text-xl lg:text-lg ${active ? '' : 'text-text-secondary'}`} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
