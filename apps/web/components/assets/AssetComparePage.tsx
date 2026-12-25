'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CARD, CardTitle, EmptyState, LoadError, PageBar, PageColumns, PageSkeleton, RowText, Skeleton, SummaryHero } from '@/components/common';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { MdExpandMore } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { percentText } from '@/lib/utils/percent';
import type { AssetCompareResult } from '@/lib/services/asset-compare.service';
import { useApi } from '@/lib/client/api';
import { fullMonthLabel, MONTH_KEY } from '@/lib/utils/month-key';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';

// h-11(44px)은 최소 터치 타겟이라 더 줄이지 않는다.
const TRIGGER =
  'flex h-11 w-full cursor-pointer items-center justify-between gap-0.5 rounded-[12px] border border-[var(--border)] bg-bg-card px-2 text-sm min-[360px]:gap-2 min-[360px]:px-3 font-semibold text-text-primary transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70';
const OPTION =
  'flex min-h-11 w-full cursor-pointer items-center whitespace-nowrap px-2 text-left text-sm transition-colors min-[360px]:px-3 disabled:cursor-not-allowed disabled:opacity-40';

/** Date 롤오버에 기대지 않고 명시적으로 센다. 연도를 넘는 비교가 흔하다. */
function monthGap(from: string, to: string): number {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

/** 옵션 버튼은 열린 뒤 Tab으로 순회된다 — 가짜 listbox 역할 대신 진짜 버튼을 쓴다. */
function MonthDropdown({
  label,
  value,
  options,
  disabledValue,
  onSelect,
}: {
  label: string;
  value: string;
  options: string[];
  disabledValue: string;
  onSelect: (month: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);
  useEscapeKey(open, () => setOpen(false));

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-label={`${label}: ${fullMonthLabel(value)}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={TRIGGER}
      >
        <span className="whitespace-nowrap">{fullMonthLabel(value)}</span>
        <MdExpandMore
          className={`shrink-0 text-lg text-text-secondary transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 max-h-60 w-full overflow-y-auto overflow-x-hidden rounded-[12px] border border-[var(--border)] bg-bg-card shadow-2xl">
          {options.map((month) => (
            <button
              key={month}
              type="button"
              disabled={month === disabledValue}
              // 목록이 길면 선택된 달이 스크롤 밖에 있다. 열자마자 보이게 맞춘다.
              ref={
                month === value
                  ? (el) => {
                      el?.scrollIntoView({ block: 'nearest' });
                    }
                  : undefined
              }
              onClick={() => {
                onSelect(month);
                setOpen(false);
              }}
              aria-pressed={month === value}
              className={`${OPTION} ${month === value ? 'bg-accent-blue/20 font-semibold text-accent-blue' : 'text-text-primary enabled:hover:bg-bg-card-hover'}`}
            >
              {fullMonthLabel(month)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface CompareRow {
  key: string;
  name: string;
  /** null = 그 달 기록 없음(잔액 묶음 한정). 흐름 묶음은 안 오갔으면 0이다. */
  fromKrw: number | null;
  toKrw: number | null;
  deltaKrw: number;
  deleted?: boolean;
}

/** 자산·수입·저축은 늘면 mint, 지출은 줄면 mint. 평가손익이 아니라 증권의 빨강·파랑은 쓰지 않는다 */
function deltaTone(delta: number, goodWhenUp = true): string {
  if (delta === 0) return 'text-text-muted';
  return delta > 0 === goodWhenUp ? 'text-accent-mint' : 'text-accent-coral';
}

const deltaText = (delta: number) => (delta === 0 ? '그대로' : formatSignedCurrency(delta));

const amountOrNone = (krw: number | null) => (krw === null ? '기록 없음' : formatCurrency(krw));

/** 앞 달 → 뒤 달. 같으면 한 번만 */
const rangeText = (from: number | null, to: number | null) => (from === to ? amountOrNone(to) : `${amountOrNone(from)} → ${amountOrNone(to)}`);

/**
 * 두 달을 견주는 묶음 하나: 줄마다 이름과 차액, 그 아래 '앞 달 → 뒤 달'.
 * 전에는 네 칸짜리 표가 여섯 번 되풀이돼 좁은 화면에서 금액을 '421만'으로 줄여야 했다.
 */
function CompareGroup({ title, rows, goodWhenUp, showTotal = true }: { title: string; rows: CompareRow[]; goodWhenUp?: boolean; showTotal?: boolean }) {
  if (rows.length === 0) return null;
  // null은 "그 달 없던 항목"이라 합계에 0으로 들어간다(차액 계산과 같은 규칙)
  const sum = (pick: (row: CompareRow) => number | null) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
  const delta = sum((row) => row.deltaKrw);
  const hasTotal = showTotal && rows.length > 1;

  return (
    <section className={CARD}>
      <CardTitle
        className={hasTotal ? 'mb-0.5' : undefined}
        action={
          hasTotal && (
            <span className={`whitespace-nowrap text-base font-semibold tabular-nums lg:text-lg ${deltaTone(delta, goodWhenUp)}`}>
              {deltaText(delta)}
            </span>
          )
        }
      >
        {title}
      </CardTitle>
      {hasTotal && (
        <p className="mb-3 border-b border-[var(--border)] pb-3 text-xs tabular-nums text-text-muted lg:text-sm">
          합계 {rangeText(sum((row) => row.fromKrw), sum((row) => row.toKrw))}
        </p>
      )}
      <ul className="flat-list">
        {rows.map((row) => (
          <li key={row.key} className="flat-row">
            <RowText
              hasIcon={false}
              title={row.name}
              value={deltaText(row.deltaKrw)}
              valueTone={deltaTone(row.deltaKrw, goodWhenUp)}
              meta={`${rangeText(row.fromKrw, row.toKrw)}${row.deleted ? ' · 삭제됨' : ''}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AssetComparePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const { data: stored, error: monthsError, refetch: refetchMonths } = useApi<{ months: string[] }>('/api/assets/compare/months');
  const months = stored?.months;
  // 달을 바꿀 때마다 화면이 뼈대로 무너지면 비교 자체가 불가능하다 — 앞 답을 흐리게 남긴다
  const { data, isStale, error, refetch } = useApi<AssetCompareResult>(
    from && to ? `/api/assets/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : null,
    { keepPrevious: true }
  );

  // 쿼리 없이 진입하면 저장된 마지막 두 달로 채운다. "6개월 전"처럼 계산하면 저장 안 된 달을 가리킬 수 있다.
  useEffect(() => {
    if (!months || months.length < 2 || (from && to)) return;
    const last = months[months.length - 1];
    const prev = months[months.length - 2];
    router.replace(`/assets/compare?from=${prev}&to=${last}`);
  }, [months, from, to, router]);

  /** 오래된 링크의 미저장 달도 옵션에 넣는다. 빼면 select가 URL과 다른 달을 표시한다(= 거짓말). */
  const optionMonths = useMemo(() => {
    const all = new Set(months ?? []);
    if (from) all.add(from);
    if (to) all.add(to);
    return [...all].sort();
  }, [months, from, to]);

  const showRecentRange = () => {
    if (!months || months.length < 2) return;
    router.replace(`/assets/compare?from=${months[months.length - 2]}&to=${months[months.length - 1]}`);
  };

  const selectRange = (nextFrom: string, nextTo: string) => {
    // 역순 선택은 조용히 스왑한다. 의도가 명백하고 결과 화면이 곧 피드백이다.
    const [earlier, later] = nextFrom <= nextTo ? [nextFrom, nextTo] : [nextTo, nextFrom];
    void leaveDialogGuard().then(() => router.replace(`/assets/compare?from=${earlier}&to=${later}`));
  };

  const picker = from && to && (
    <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1 min-[360px]:gap-2 lg:ml-auto lg:w-auto">
      <MonthDropdown
        label="비교 시작 월"
        value={from}
        options={optionMonths}
        disabledValue={to}
        onSelect={(month) => selectRange(month, to)}
      />
      <span className="shrink-0 text-text-muted" aria-hidden>
        →
      </span>
      <MonthDropdown
        label="비교 종료 월"
        value={to}
        options={optionMonths}
        disabledValue={from}
        onSelect={(month) => selectRange(from, month)}
      />
    </div>
  );

  if (!months && monthsError) {
    return (
      <div className="animate-[fadeIn_0.2s_ease-out]">
        <PageBar title="월 비교" />
        <LoadError message={monthsError} onRetry={refetchMonths} />
      </div>
    );
  }

  if (!months) {
    return (
      <div className="animate-[fadeIn_0.2s_ease-out]">
        <PageBar title="월 비교">
          <Skeleton className="h-11 w-full rounded-[12px] lg:w-72" />
        </PageBar>
        <PageSkeleton />
      </div>
    );
  }

  if (months.length < 2) {
    return (
      <div className="animate-[fadeIn_0.2s_ease-out]">
        <PageBar title="월 비교" />
        <section className={CARD}>
          <EmptyState title="비교할 월간 기록이 부족합니다" action={{ label: '연간 자산 보기', href: '/assets/year' }}>
            매달 말일에 저장된 자산이 두 달 이상 쌓이면 두 시점을 나란히 볼 수 있습니다
          </EmptyState>
        </section>
      </div>
    );
  }

  // 오래된 링크나 손으로 고친 주소. '다시 시도'로는 풀리지 않으므로 되돌아갈 길을 준다
  const missing = [from, to].filter((month): month is string => !!month && !months.includes(month));
  const isComparable = missing.length === 0 && (from === null || from !== to);

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="월 비교">{picker}</PageBar>

      {!isComparable ? (
        <section className={CARD}>
          <EmptyState
            title={missing.length > 0 && missing.every((month) => MONTH_KEY.test(month)) ? `${missing.map(fullMonthLabel).join(', ')} 기록이 없습니다` : '이 두 달은 비교할 수 없습니다'}
            action={{ label: '최근 두 달로 보기', onClick: showRecentRange }}
          >
            매달 말일에 저장된 기록이 있는 서로 다른 두 달만 비교할 수 있습니다
          </EmptyState>
        </section>
      ) : !data ? (
        error ? <LoadError message={error} onRetry={refetch} /> : <PageSkeleton />
      ) : (
        <div className={`transition-opacity ${isStale ? 'opacity-60' : ''}`} aria-busy={isStale}>
          <PageColumns
            summary={
              <SummaryHero
                label={`${monthGap(data.from.month, data.to.month)}개월 사이 총자산`}
                value={deltaText(data.totalDeltaKrw)}
                valueTone={deltaTone(data.totalDeltaKrw)}
                // 시작 총자산이 0이면 변화율이 무한대다. 숫자 대신 아예 뺀다.
                sub={
                  [
                    data.from.totalAssetKrw > 0 && percentText((data.totalDeltaKrw / data.from.totalAssetKrw) * 100, { signed: true }),
                    data.flows.throughDay && `수입·지출·저축은 두 달 모두 ${data.flows.throughDay}일까지 셉니다`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                stats={[
                  { label: fullMonthLabel(data.from.month), value: formatCurrency(data.from.totalAssetKrw) },
                  { label: fullMonthLabel(data.to.month), value: formatCurrency(data.to.totalAssetKrw) },
                ]}
              />
            }
          >
            {/* 왼쪽은 월말에 있던 돈, 오른쪽은 그 달에 오간 돈. 한쪽만 있으면 넓게 쓴다 */}
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <div className="grid gap-4 empty:hidden xl:only:col-span-2">
                <CompareGroup
                  title="자산 종류"
                  showTotal={false}
                  rows={[
                    { key: 'cash', name: '현금', ...data.buckets.cash },
                    { key: 'investment', name: '투자', ...data.buckets.investment },
                    { key: 'savings', name: '저축', ...data.buckets.savings },
                    { key: 'other', name: '기타', ...data.buckets.other },
                  ].filter((row) => row.fromKrw !== 0 || row.toKrw !== 0)}
                />
                {/* 원금을 갚으면 총자산만 줄어 손해처럼 보인다. 자산 화면과 같은 부호(부채는 빼는 돈)로 순자산까지 */}
                {(data.from.liabilityKrw !== 0 || data.to.liabilityKrw !== 0) && (
                  <CompareGroup
                    title="부채와 순자산"
                    showTotal={false}
                    rows={[
                      { key: 'debt', name: '부채', fromKrw: 0 - data.from.liabilityKrw, toKrw: 0 - data.to.liabilityKrw, deltaKrw: data.from.liabilityKrw - data.to.liabilityKrw },
                      {
                        key: 'net',
                        name: '순자산',
                        fromKrw: data.from.totalAssetKrw - data.from.liabilityKrw,
                        toKrw: data.to.totalAssetKrw - data.to.liabilityKrw,
                        deltaKrw: data.totalDeltaKrw - (data.to.liabilityKrw - data.from.liabilityKrw),
                      },
                    ]}
                  />
                )}
                <CompareGroup title="투자 계좌" rows={data.rankings.investmentAccounts} />
                <CompareGroup title="기타 자산" rows={data.rankings.otherItems} />
              </div>
              {data.flows.income.length + data.flows.expense.length + data.flows.savings.length > 0 && (
                <div className="grid gap-4">
                  <CompareGroup title="수입" rows={data.flows.income} />
                  <CompareGroup title="지출" rows={data.flows.expense} goodWhenUp={false} />
                  <CompareGroup title="저축" rows={data.flows.savings} />
                </div>
              )}
            </div>
          </PageColumns>
        </div>
      )}
    </div>
  );
}
