'use client';

import { startTransition, useOptimistic } from 'react';
import { useApi } from '@/lib/client/api';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import { fullMonthLabel, moveMonth } from '@/lib/utils/month-key';
import Stepper from './Stepper';

interface MonthStepperProps {
  month: string;
  onChange: (next: (month: string) => string) => void;
  /** 내역을 적기 전 달이어도 볼 것이 있다(먼저 등록한 자산) */
  hasEarlier?: boolean;
}

/** 달 넘기기('YYYY-MM'). 달 이름을 먼저 바꾸고 내용은 뒤이어 그린다. 기록을 시작한 달에서 멈춘다 */
export default function MonthStepper({ month, onChange, hasEarlier = false }: MonthStepperProps) {
  const { data: oldest } = useApi<{ year: number | null; month: number | null }>('/api/transactions/oldest-date');
  const [shown, setShown] = useOptimistic(month);
  const move = (delta: number) =>
    startTransition(() => {
      setShown((value) => moveMonth(value, delta));
      onChange((value) => moveMonth(value, delta));
    });

  // 아직 모르면(null) 막지 않는다
  const firstMonth = !oldest
    ? null
    : oldest.year && oldest.month
      ? `${oldest.year}-${String(oldest.month).padStart(2, '0')}`
      : currentMonthKey();

  return (
    <Stepper
      label={fullMonthLabel(shown)}
      unit="달"
      onPrevious={() => move(-1)}
      onNext={() => move(1)}
      isFirst={firstMonth !== null && shown <= firstMonth && !hasEarlier}
      isLast={shown >= currentMonthKey()}
    />
  );
}
