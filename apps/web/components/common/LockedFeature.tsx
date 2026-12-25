'use client';

import { FEATURE_LABELS, FEATURE_MIN_PLAN, type Feature } from '@/lib/entitlements';
import { CARD } from './card';
import EmptyState from './EmptyState';
import PlanBadge from './PlanBadge';

/** 요금제가 모자라 못 쓰는 화면. 빈 화면과 같은 모양으로 */
export default function LockedFeature({ feature }: { feature: Feature }) {
  return (
    <section className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
      <EmptyState title={`${FEATURE_LABELS[feature]} 기능은 잠겨 있습니다`} action={{ label: '홈으로', href: '/' }}>
        <PlanBadge plan={FEATURE_MIN_PLAN[feature]} className="mr-1.5 align-middle" />
        {FEATURE_MIN_PLAN[feature] === 'ULTIMATE' ? '' : '이상 '}요금제에서 사용할 수 있습니다
      </EmptyState>
    </section>
  );
}
