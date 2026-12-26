'use client';

import { LABEL, SelectBox } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { usePlan } from '@/hooks';
import { useAuthStore } from '@/stores';
import type { Account } from '@/components/accounts/types';

interface GoalAccountFieldProps {
  id: string;
  /** 고르지 않았으면 '' */
  value: string;
  onChange: (accountId: string, account: Account | undefined) => void;
  /** 고르면 함께 달라지는 것 */
  note?: string;
}

/**
 * 이 목표의 돈이 있는 계좌. 따로 등록한 적금과 이어 두지 않으면 같은 돈이 자산에 두 번 잡힌다.
 * 보관 계좌를 등록해 두었을 때만 묻는다 — 요금제에 계좌가 없거나 못 받으면 아무것도 그리지 않는다
 */
export default function GoalAccountField({ id, value, onChange, note }: GoalAccountFieldProps) {
  const { features } = usePlan(useAuthStore((state) => state.userId));
  const { data } = useApi<{ accounts: Account[] }>(features.includes('ASSETS') ? '/api/accounts' : null);
  const accounts = (data?.accounts ?? []).filter((account) => !account.isLiving);
  if (accounts.length === 0) return null;

  return (
    <div className="mb-5">
      <label htmlFor={id} className={LABEL}>
        돈이 있는 계좌 <span className="font-normal text-text-muted">(선택)</span>
      </label>
      <SelectBox
        id={id}
        value={value}
        options={[{ value: '', label: '고르지 않음' }, ...accounts.map((account) => ({ value: account.id, label: account.name }))]}
        onChange={(next) => onChange(next, accounts.find((account) => account.id === next))}
      />
      <p className="mt-1.5 text-xs text-text-muted">등록한 계좌에 모으고 있다면 골라주세요. 자산에 한 번만 셉니다.{note && ` ${note}.`}</p>
    </div>
  );
}
