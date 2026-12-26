'use client';

import { createElement, memo } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CARD, CardTitle, MoreLink } from '@/components/common';
import CardPending from './CardPending';
import CardStat from './CardStat';
import { getGoalIcon } from '@/components/savings/constants';
import { filledPercent } from '@/lib/utils/percent';

interface PrimaryGoal {
  id: string;
  name: string;
  icon: string;
  currentAmount: number;
  targetAmount: number;
  targetDate: string;
  isExpired?: boolean;
  progressPercent: number;
}

interface SavingsCardProps {
  primaryGoal?: PrimaryGoal | null;
  /** 목표 전체의 합 — 대표를 정하지 않았을 때 보여 준다 */
  goals?: { count: number; currentAmount: number; targetAmount: number };
  isLoading?: boolean;
  /** 지난달을 보고 있어도 모은 돈은 오늘 것이다 */
  isThisMonth?: boolean;
}

function SavingsCard({
  primaryGoal,
  goals,
  isLoading = false,
  isThisMonth = true,
}: SavingsCardProps) {
  if (isLoading) return <CardPending title="저축" />;

  const hasGoals = !!primaryGoal || (goals?.count ?? 0) > 0;
  const goalsPercent = goals ? filledPercent(goals.currentAmount, goals.targetAmount) : 0;

  return (
    <div
      className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}
    >
      <CardTitle
        className={hasGoals ? undefined : 'mb-1'}
        action={<MoreLink href="/savings" label={hasGoals ? '저축 전체 보기' : '저축 목표 정하기'}>{hasGoals ? '전체 보기' : '정하기'}</MoreLink>}
      >
        저축
        {!isThisMonth && hasGoals && <>{' '}<span className="ml-1 whitespace-nowrap text-sm font-normal text-text-muted">오늘 기준</span></>}
      </CardTitle>

      {/* 대표 저축 목표 */}
      {primaryGoal ? (
        <CardStat
          value={formatCurrency(primaryGoal.currentAmount)}
          unit={`${primaryGoal.progressPercent}%`}
          sub={
            <>
              {createElement(getGoalIcon(primaryGoal.icon), { className: 'mr-1.5 inline align-[-0.125em]', 'aria-hidden': true })}
              {primaryGoal.name}
            </>
          }
          progress={primaryGoal.progressPercent}
          rows={[
            { label: '목표 금액', value: formatCurrency(primaryGoal.targetAmount) },
            {
              label: '목표일',
              value: primaryGoal.targetDate.replace(/ 목표$/, ''),
              // 저축 목록의 '목표일 지남'과 같은 색
              sub: primaryGoal.isExpired && primaryGoal.currentAmount < primaryGoal.targetAmount && <span className="font-medium text-accent-yellow">지남</span>,
            },
          ]}
        />
      ) : goals && goals.count > 0 ? (
        <CardStat
          value={formatCurrency(goals.currentAmount)}
          unit={`${goalsPercent}%`}
          sub={`목표 ${goals.count}개`}
          progress={goalsPercent}
          rows={[{ label: '목표 금액', value: formatCurrency(goals.targetAmount) }]}
        />
      ) : (
        <p className="text-sm text-text-muted">저축 목표를 정하면 얼마나 모았는지 보여줍니다</p>
      )}
    </div>
  );
}

export default memo(SavingsCard);
