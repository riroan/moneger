'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MdCompareArrows, MdExpandMore, MdInfoOutline, MdRefresh } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency, shortMoney } from '@moneger/shared';
import { formatMonthKey, kstMonthKey } from '@/lib/utils/asset-month';
import { pnlClass, pnlMark, signedPercent } from '@/lib/utils/pnl';
import type { AssetCompareResult } from '@/lib/services/asset-compare.service';

const CARD = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px] sm:p-5';
const ICON_BTN =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card px-3 text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
const TRIGGER =
  'flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-base font-semibold text-text-primary transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70';
const OPTION =
  'w-full cursor-pointer border-b border-[var(--border)] px-4 py-3 text-left text-[15px] text-text-primary transition-colors last:border-b-0 hover:bg-bg-card-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';
const NEUTRAL_BADGE =
  'shrink-0 rounded-lg border border-[var(--border)] bg-bg-secondary px-2 py-0.5 text-xs font-medium text-text-muted';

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

/** rangeStart/rangeEnd는 KST 월 경계를 UTC로 표현한 ISO다. ISO를 그대로 자르면 한 달 어긋난다. */
function monthKeyFromIso(iso: string): string {
  return formatMonthKey(kstMonthKey(new Date(iso)));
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <button
        type="button"
        aria-label={`${label}: ${fullMonthLabel(value)}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={TRIGGER}
      >
        <span className="truncate">{fullMonthLabel(value)}</span>
        <MdExpandMore
          className={`shrink-0 text-xl text-text-secondary transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-60 overflow-y-auto rounded-[12px] border border-[var(--border)] bg-bg-card shadow-2xl">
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
              className={`${OPTION} ${month === value ? 'bg-bg-card-hover font-semibold' : ''}`}
            >
              {fullMonthLabel(month)}
            </button>
          ))}
        </div>
      )}
    </div>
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
  }, [userId, reloadKey]);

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
          setError({ message: json.error ?? FETCH_FAILED, code: json.code, missingMonths: json.missingMonths });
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
  }, [from, to, reloadKey]);

  /** 오래된 링크의 미저장 달도 옵션에 넣는다. 빼면 select가 URL과 다른 달을 표시한다(= 거짓말). */
  const optionMonths = useMemo(() => {
    const all = new Set(months ?? []);
    if (from) all.add(from);
    if (to) all.add(to);
    return [...all].sort();
  }, [months, from, to]);

  const rows = useMemo(() => {
    if (!data) return [];
    return [
      ...data.rankings.investmentAccounts.map((row) => ({ ...row, bucketLabel: '투자' })),
      ...data.rankings.otherItems.map((row) => ({ ...row, bucketLabel: '기타' })),
    ].sort((a, b) => Math.abs(b.deltaKrw) - Math.abs(a.deltaKrw));
  }, [data]);

  const showRecentRange = () => {
    if (!months || months.length < 2) return;
    router.replace(`/assets/compare?from=${months[months.length - 2]}&to=${months[months.length - 1]}`);
  };

  const selectRange = (nextFrom: string, nextTo: string) => {
    // 역순 선택은 조용히 스왑한다. 의도가 명백하고 결과 화면이 곧 피드백이다.
    const [earlier, later] = nextFrom <= nextTo ? [nextFrom, nextTo] : [nextTo, nextFrom];
    router.replace(`/assets/compare?from=${earlier}&to=${later}`);
  };

  // 화면 간 이동은 헤더 메뉴가 이미 담당한다(/assets, /assets/compare, /analytics).
  const header = (
    <div className="flex min-w-0 items-center gap-3">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-text-secondary">
        <MdCompareArrows className="text-2xl" />
      </span>
      <h1 className="min-w-0 truncate text-xl font-bold tracking-tight text-text-primary sm:text-3xl">월 비교</h1>
    </div>
  );

  const picker = from && to && (
    <div>
      <div className="flex items-center gap-2">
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
      <p className="mt-2 text-xs text-text-muted">월말 기록이 저장된 달만 선택할 수 있어요</p>
    </div>
  );

  if (monthsError) {
    return (
      <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
        {header}
        <section className={CARD}>
          <div className="text-base font-semibold text-text-primary">비교할 수 있는 달을 불러오지 못했어요</div>
          <button className={`${ICON_BTN} mt-4 gap-2`} onClick={() => setReloadKey((key) => key + 1)}>
            <MdRefresh className="text-lg" aria-hidden />
            다시 불러오기
          </button>
        </section>
      </div>
    );
  }

  if (!months) {
    return (
      <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
        {header}
        <div className="flex items-center gap-2">
          <div className="h-12 flex-1 animate-pulse rounded-xl bg-bg-secondary" />
          <span className="text-text-muted" aria-hidden>
            →
          </span>
          <div className="h-12 flex-1 animate-pulse rounded-xl bg-bg-secondary" />
        </div>
        <div className={`${CARD} h-[120px] animate-pulse`} />
        <div className={`${CARD} h-[300px] animate-pulse`} />
        <div className={`${CARD} h-[136px] animate-pulse`} />
        <div className={`${CARD} h-[220px] animate-pulse`} />
        <div className={`${CARD} h-[260px] animate-pulse`} />
      </div>
    );
  }

  if (months.length < 2) {
    return (
      <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
        {header}
        <section className={`${CARD} py-10 text-center`}>
          <div className="text-base font-semibold text-text-primary">비교할 월간 기록이 아직 부족해요</div>
          <p className="mx-auto mt-2 max-w-[380px] text-sm leading-6 text-text-muted">
            월말 스냅샷이 두 달 이상 쌓이면 두 시점을 나란히 비교할 수 있어요. 지금은 {months.length}개월치가 있어요.
          </p>
          <Link href="/assets" className={`${ICON_BTN} mt-5 text-sm`}>
            자산 현황 보기
          </Link>
        </section>
      </div>
    );
  }

  const breakdown = data?.breakdown;
  const causes = breakdown
    ? [
        {
          key: 'investment',
          label: '투자 잔액 변화',
          desc: '증권 계좌 잔액 차이 (입출금 포함)',
          value: breakdown.investmentChangeKrw,
          separated: false,
        },
        {
          key: 'other',
          label: '기타자산 변화',
          desc: '기타 자산 항목 합계 차이',
          value: breakdown.otherAssetChangeKrw,
          separated: false,
        },
        {
          key: 'flow',
          label: '기록된 수입−소비',
          desc: `${monthKeyFromIso(breakdown.rangeStart)} ~ ${monthKeyFromIso(breakdown.rangeEnd)} 거래 합계`,
          value: breakdown.recordedNetFlowKrw,
          separated: false,
        },
        // 잔차는 위 3개 항과 완전히 같은 클래스로 그린다. 0이어도 지우지 않는다.
        {
          key: 'residual',
          label: '설명되지 않은 차이',
          desc: '가계부에 기록되지 않은 현금 변동',
          value: breakdown.unexplainedKrw,
          separated: true,
        },
      ]
    : [];
  const maxCause = Math.max(1, ...causes.map((cause) => Math.abs(cause.value)));

  const bucketTiles = data
    ? [
        { key: 'cash', label: '현금', ...data.buckets.cash },
        { key: 'investment', label: '투자', ...data.buckets.investment },
        { key: 'savings', label: '저축', ...data.buckets.savings },
        { key: 'other', label: '기타', ...data.buckets.other },
      ]
    : [];

  const categoryRows = data?.expenseCategories ?? [];
  const categoryDelta = categoryRows.reduce((sum, row) => sum + row.deltaKrw, 0);
  // 0을 축으로 좌우로 뻗는 막대라 최대 절대값이 반폭(50%)을 차지한다.
  const maxCategoryDelta = Math.max(1, ...categoryRows.map((row) => Math.abs(row.deltaKrw)));

  const specialCount = rows.filter((row) => row.deleted || row.oneSidedOnly).length;
  const bannerText = [
    rows.some((row) => row.oneSidedOnly) &&
      '일부 항목은 한쪽 달에만 기록이 있어요. 신규 취득이나 처분으로 단정할 수 없어 그대로 표시합니다.',
    rows.some((row) => row.deleted) && '삭제된 항목도 그달엔 보유했던 자산이라 순위에 포함합니다.',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
      {header}
      {picker}

      {error ? (
        <section className={CARD}>
          {error.code ? (
            <>
              <div className="text-base font-semibold text-text-primary">
                {error.missingMonths?.length
                  ? `${error.missingMonths.map(fullMonthLabel).join(', ')}은 저장된 월간 기록이 없어요`
                  : '이 두 달은 비교할 수 없어요'}
              </div>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                월말 스냅샷이 있는 서로 다른 두 달만 비교할 수 있어요. 오래된 링크로 들어오셨다면 아래로 다시 시작하세요.
              </p>
              <button className={`${ICON_BTN} mt-4 text-sm`} onClick={showRecentRange}>
                최근 두 달로 보기
              </button>
            </>
          ) : (
            <>
              <div className="text-base font-semibold text-text-primary">{FETCH_FAILED}</div>
              <button className={`${ICON_BTN} mt-4 gap-2`} onClick={() => setReloadKey((key) => key + 1)}>
                <MdRefresh className="text-lg" aria-hidden />
                다시 불러오기
              </button>
            </>
          )}
        </section>
      ) : !data ? (
        <>
          <div className={`${CARD} h-[120px] animate-pulse`} />
          <div className={`${CARD} h-[300px] animate-pulse`} />
          <div className={`${CARD} h-[136px] animate-pulse`} />
          <div className={`${CARD} h-[220px] animate-pulse`} />
          <div className={`${CARD} h-[260px] animate-pulse`} />
        </>
      ) : (
        // 재조회 중에도 스켈레톤으로 되돌아가지 않는다. 필터를 바꿀 때마다 화면이 무너지면 비교 자체가 불가능하다.
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {/* 아래 카테고리 표와 같은 A월 | B월 | 차액 열 구조. 세 숫자를 같은 크기로 둬야 '비교'로 읽힌다. */}
          <section className={CARD}>
            <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
              <div className="min-w-0">
                <div className="text-xs font-medium text-text-muted">{fullMonthLabel(data.from.month)}</div>
                <div className="mt-1 truncate tabular-nums text-xl font-bold text-text-primary sm:text-2xl">
                  {formatCurrency(data.from.totalAssetKrw)}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-xs font-medium text-text-muted">
                  <span className="text-text-muted" aria-hidden>
                    →{' '}
                  </span>
                  {fullMonthLabel(data.to.month)}
                </div>
                <div className="mt-1 truncate tabular-nums text-xl font-bold text-text-primary sm:text-2xl">
                  {formatCurrency(data.to.totalAssetKrw)}
                </div>
              </div>

              {/* 결론 칸이라 구분선을 둔다 — 모바일은 위로 접히니 border-t, 데스크톱은 border-l. */}
              <div className="min-w-0 border-t border-[var(--border)] pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                <div className="text-xs font-medium text-text-muted">총자산 차액</div>
                <div
                  className={`mt-1 flex items-baseline gap-2 truncate tabular-nums text-xl font-bold sm:text-2xl ${pnlClass(
                    data.totalDeltaKrw
                  )}`}
                >
                  <span aria-hidden>{pnlMark(data.totalDeltaKrw)}</span>
                  <span aria-hidden>{formatSignedCurrency(data.totalDeltaKrw)}</span>
                  <span className="sr-only">
                    {fullMonthLabel(data.from.month)} 대비 {fullMonthLabel(data.to.month)} 총자산
                    {data.totalDeltaKrw >= 0 ? ' 증가 ' : ' 감소 '}
                    {formatCurrency(Math.abs(data.totalDeltaKrw))}
                  </span>
                </div>
                {/* 시작 총자산이 0이면 변화율이 무한대다. 숫자 대신 아예 뺀다. */}
                {data.from.totalAssetKrw !== 0 && (
                  <div className={`mt-1 tabular-nums text-sm font-semibold ${pnlClass(data.totalDeltaKrw)}`}>
                    {signedPercent(data.totalDeltaKrw / data.from.totalAssetKrw)}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 text-xs text-text-muted">{monthGap(data.from.month, data.to.month)}개월 간격</div>
          </section>

          <section className={CARD}>
            {/* 총액은 바로 위 배너에 크게 있다. 헤더에 또 적으면 같은 숫자가 두 번 보인다. */}
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">왜 달라졌나</h2>

            <div className="mt-5 space-y-4">
              {causes.map((cause) => (
                // 구분선은 축소가 아니라 범주 구분이다 — 위 3개는 측정치, 마지막은 잔차.
                <div key={cause.key} className={cause.separated ? 'border-t border-[var(--border)] pt-4' : ''}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary">{cause.label}</div>
                      <div className="mt-0.5 text-xs text-text-muted">{cause.desc}</div>
                    </div>
                    <span className={`shrink-0 tabular-nums text-sm font-bold ${pnlClass(cause.value)}`}>
                      {pnlMark(cause.value)} {formatSignedCurrency(cause.value)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-bg-primary">
                    <div
                      className={`h-full rounded-full ${
                        cause.value > 0 ? 'bg-accent-coral' : cause.value < 0 ? 'bg-accent-blue' : 'bg-bg-secondary'
                      }`}
                      style={{ width: `${Math.round((Math.abs(cause.value) / maxCause) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">버킷별 증감</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {bucketTiles.map((tile) => (
                <div
                  key={tile.key}
                  className="min-w-0 rounded-xl border border-[var(--border)] bg-bg-primary px-3 py-3"
                >
                  <div className="text-xs font-bold text-text-muted">{tile.label}</div>
                  <div className={`mt-2 truncate tabular-nums text-lg font-bold ${pnlClass(tile.deltaKrw)}`}>
                    {pnlMark(tile.deltaKrw)} {formatSignedCurrency(tile.deltaKrw)}
                  </div>
                  <div className="mt-1 truncate text-xs tabular-nums text-text-muted">
                    {shortMoney(tile.fromKrw)} → {shortMoney(tile.toKrw)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={CARD}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-base font-semibold text-text-primary sm:text-lg">항목별 증감 순위</h2>
              {specialCount > 0 && (
                <span className="rounded-lg bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-muted">
                  특수 표시 {specialCount}건
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-text-muted">
              변화가 큰 순. 현금·저축은 항목 이력이 없어 순위에 나오지 않아요.
            </p>

            {bannerText && (
              <div className="mt-3 flex gap-2 rounded-xl border border-[var(--border)] bg-bg-secondary px-3 py-2.5 text-xs leading-5 text-text-muted">
                <MdInfoOutline className="mt-0.5 shrink-0 text-sm" aria-hidden />
                <span>{bannerText}</span>
              </div>
            )}

            {rows.length === 0 ? (
              <p className="mt-4 text-sm text-text-muted">두 달 모두 기록된 투자 계좌·기타 자산 항목이 없어요.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {rows.map((row) => (
                  <li
                    key={`${row.bucketLabel}-${row.key}`}
                    className="rounded-xl border border-[var(--border)] bg-bg-primary px-3 py-3"
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-xs text-text-muted">{row.bucketLabel} ·</span>
                        <span className="min-w-0 truncate text-sm font-bold text-text-primary">{row.name}</span>
                        {/* 두 뱃지 모두 중립 회색. 파랑은 "신규"로, 코랄/블루는 손익으로 오독된다. */}
                        {row.oneSidedOnly && <span className={NEUTRAL_BADGE}>한쪽 달만 기록됨</span>}
                        {row.deleted && <span className={NEUTRAL_BADGE}>삭제됨</span>}
                      </div>
                      <div
                        className={`shrink-0 tabular-nums text-sm font-bold sm:text-right ${pnlClass(row.deltaKrw)}`}
                      >
                        {pnlMark(row.deltaKrw)} {formatSignedCurrency(row.deltaKrw)}
                      </div>
                    </div>
                    <div className="mt-1 truncate text-xs tabular-nums text-text-muted">
                      {row.fromKrw == null ? '기록 없음' : shortMoney(row.fromKrw)}
                      {' → '}
                      {row.toKrw == null ? '기록 없음' : shortMoney(row.toKrw)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={CARD}>
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold text-text-primary sm:text-lg">카테고리별 지출 차액</h2>
              {categoryRows.length > 0 && (
                <span className={`shrink-0 tabular-nums text-base font-bold ${pnlClass(categoryDelta)}`}>
                  {pnlMark(categoryDelta)} {formatSignedCurrency(categoryDelta)}
                </span>
              )}
            </div>
            {/* 구간이 위 분해와 다르다(한 달치 vs 누적). 밝히지 않으면 합이 안 맞는 걸로 읽힌다. */}
            <p className="mt-1 text-xs leading-5 text-text-muted">
              {fullMonthLabel(data.from.month)} 한 달 대비 {fullMonthLabel(data.to.month)} 한 달. 저축 이체와 카테고리
              미지정 지출은 빠져 있어 위 &lsquo;기록된 수입−소비&rsquo;와 합이 다릅니다.
            </p>

            {categoryRows.length === 0 ? (
              <p className="mt-4 text-sm text-text-muted">두 달 모두 카테고리가 지정된 지출이 없어요.</p>
            ) : (
              // 좁은 화면에서 4열이 눌리면 금액이 줄바꿈돼 비교가 안 된다. 카드가 아니라 표가 가로로 넘친다.
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[340px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-medium text-text-muted">
                      <th scope="col" className="py-2 pr-3 text-left">
                        카테고리
                      </th>
                      <th scope="col" className="px-2 py-2 text-right tabular-nums">
                        {data.from.month}
                      </th>
                      <th scope="col" className="px-2 py-2 text-right tabular-nums">
                        {data.to.month}
                      </th>
                      <th scope="col" className="py-2 pl-2 text-right">
                        차액
                      </th>
                      {/* 막대는 금액·부호를 이미 글로 적은 뒤의 보조 표시. 좁은 화면에선 아예 뺀다. */}
                      <th scope="col" className="hidden w-28 pl-3 sm:table-cell">
                        <span className="sr-only">증감 막대</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryRows.map((row) => {
                      const width = `${(Math.abs(row.deltaKrw) / maxCategoryDelta) * 50}%`;
                      return (
                        <tr key={row.key} className="border-b border-[var(--border)] last:border-b-0">
                          <th scope="row" className="py-2.5 pr-3 text-left text-sm font-bold text-text-primary">
                            {row.name}
                          </th>
                          <td className="px-2 py-2.5 text-right tabular-nums text-text-secondary">
                            {formatCurrency(row.fromKrw)}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums text-text-secondary">
                            {formatCurrency(row.toKrw)}
                          </td>
                          <td
                            className={`whitespace-nowrap py-2.5 pl-2 text-right font-bold tabular-nums ${pnlClass(
                              row.deltaKrw
                            )}`}
                          >
                            {pnlMark(row.deltaKrw)} {formatSignedCurrency(row.deltaKrw)}
                          </td>
                          <td className="hidden pl-3 sm:table-cell">
                            <div className="relative h-2 rounded-full bg-bg-secondary" aria-hidden>
                              <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--border)]" />
                              <div
                                className={`absolute inset-y-0 rounded-full ${
                                  row.deltaKrw > 0 ? 'bg-accent-coral' : 'bg-accent-blue'
                                }`}
                                style={row.deltaKrw >= 0 ? { left: '50%', width } : { right: '50%', width }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
