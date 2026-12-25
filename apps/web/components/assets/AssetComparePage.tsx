'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CARD, CardTitle, EmptyState, LoadError, PageBar, PageColumns, PageSkeleton, RowText, Skeleton, SummaryHero } from '@/components/common';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { MdExpandMore } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { percentText } from '@/lib/utils/percent';
import type { AssetCompareResult } from '@/lib/services/asset-compare.service';
import { errorText } from '@/lib/client/error-text';
import { useModalStore } from '@/stores';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';

// h-11(44px)은 최소 터치 타겟이라 더 줄이지 않는다.
const TRIGGER =
  'flex h-11 w-full cursor-pointer items-center justify-between gap-0.5 rounded-[12px] border border-[var(--border)] bg-bg-card px-2 text-sm min-[360px]:gap-2 min-[360px]:px-3 font-semibold text-text-primary transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70';
const OPTION =
  'flex min-h-11 w-full cursor-pointer items-center whitespace-nowrap px-2 text-left text-sm transition-colors min-[360px]:px-3 disabled:cursor-not-allowed disabled:opacity-40';

const FETCH_FAILED = '비교 데이터를 불러오지 못했습니다';

interface CompareError {
  message: string;
  /** 있으면 파라미터·데이터 문제(안내 + 복구 CTA), 없으면 인증·서버 실패(재시도). 문구 매칭 금지. */
  code?: string;
  missingMonths?: string[];
}

function fullMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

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
              isPlain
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

export default function AssetComparePage({ userId }: { userId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const [months, setMonths] = useState<string[] | null>(null);
  const [monthsError, setMonthsError] = useState(false);
  const [data, setData] = useState<AssetCompareResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<CompareError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // 이번 달과 견주는 중에 내역을 적거나 당겨서 새로 고치면 다시 받는다
  const transactionVersion = useModalStore((state) => state.transactionVersion);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- error reset for fetch
    setMonthsError(false);

    fetch('/api/assets/compare/months')
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success) setMonths(json.data.months as string[]);
        else setMonthsError(true);
      })
      .catch(() => {
        if (!cancelled) setMonthsError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey, transactionVersion]);

  // 쿼리 없이 진입하면 저장된 마지막 두 달로 채운다. "6개월 전"처럼 계산하면 저장 안 된 달을 가리킬 수 있다.
  useEffect(() => {
    if (!months || months.length < 2 || (from && to)) return;
    const last = months[months.length - 1];
    const prev = months[months.length - 2];
    router.replace(`/assets/compare?from=${prev}&to=${last}`);
  }, [months, from, to, router]);

  useEffect(() => {
    if (!from || !to) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading reset for fetch
    setLoading(true);

    fetch(`/api/assets/compare?from=${from}&to=${to}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success) {
          setData(json.data as AssetCompareResult);
          setError(null);
        } else {
          setData(null);
          setError({ message: errorText(json.error, FETCH_FAILED), code: json.code, missingMonths: json.missingMonths });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setData(null);
        setError({ message: FETCH_FAILED });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [from, to, reloadKey, transactionVersion]);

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

  if (monthsError) {
    return (
      <div className="animate-[fadeIn_0.2s_ease-out]">
        <PageBar title="월 비교" />
        <LoadError message="비교할 수 있는 달을 불러오지 못했습니다" onRetry={() => setReloadKey((key) => key + 1)} />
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

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="월 비교">{picker}</PageBar>

      {error?.code ? (
        <section className={CARD}>
          <EmptyState
            title={error.missingMonths?.length ? `${error.missingMonths.map(fullMonthLabel).join(', ')} 기록이 없습니다` : '이 두 달은 비교할 수 없습니다'}
            action={{ label: '최근 두 달로 보기', onClick: showRecentRange }}
          >
            매달 말일에 저장된 기록이 있는 서로 다른 두 달만 비교할 수 있습니다
          </EmptyState>
        </section>
      ) : error ? (
        <LoadError message={FETCH_FAILED} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : !data ? (
        <PageSkeleton />
      ) : (
        // 재조회 중에도 스켈레톤으로 되돌아가지 않는다. 필터를 바꿀 때마다 화면이 무너지면 비교 자체가 불가능하다.
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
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
