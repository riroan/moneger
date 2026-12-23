'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MdCompareArrows, MdExpandMore, MdInfoOutline, MdRefresh } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency, shortMoney } from '@moneger/shared';
import { pnlClass, signedPercent } from '@/lib/utils/pnl';
import type { AssetCompareResult } from '@/lib/services/asset-compare.service';
import { errorText } from '@/lib/client/error-text';

const CARD = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px] sm:p-5';
const ICON_BTN =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card px-3 text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
// h-11(44px)은 최소 터치 타겟이라 더 줄이지 않는다.
const TRIGGER =
  'flex h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70';
const OPTION =
  'w-full cursor-pointer whitespace-nowrap border-b border-[var(--border)] px-3 py-2.5 text-left text-sm text-text-primary transition-colors last:border-b-0 hover:bg-bg-card-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';
// shrink-0을 쓰지 않는다 — 좁은 항목 열(모바일 90px)에서 뱃지가 안 줄면 표가 가로로 넘친다.
const NEUTRAL_BADGE =
  'rounded-lg border border-[var(--border)] bg-bg-secondary px-2 py-0.5 text-xs font-medium text-text-muted';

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
    // 폭은 내용에 맞춘다. flex-1로 늘리면 "2026년 6월" 한 줄에 화면 절반을 쓴다.
    <div ref={ref} className="relative">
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

interface CompareTableRow {
  key: string;
  name: string;
  /** null = 그 달 기록 없음(잔액 섹션 한정). 흐름 섹션은 안 오갔으면 0이다. */
  fromKrw: number | null;
  toKrw: number | null;
  deltaKrw: number;
  badges?: string[];
}

/**
 * 좁은 화면에서만 축약 표기(`2,475만`). 정확 금액은 11자라 4열이 390px 폰에 안 들어가고,
 * 표가 가로로 스크롤되면 두 달을 나란히 못 봐서 비교 자체가 안 된다.
 * sm 이상은 정확 금액 그대로.
 */
function Amount({ krw }: { krw: number | null }) {
  if (krw == null) return <span className="text-text-muted">기록 없음</span>;
  return (
    <>
      <span className="sm:hidden">{shortMoney(krw)}</span>
      <span className="hidden sm:inline">{formatCurrency(krw)}</span>
    </>
  );
}

/** 차액은 부호가 방향을 지므로 축약해도 +를 붙인다(shortMoney는 음수 −만 붙인다). */
function SignedAmount({ krw }: { krw: number }) {
  return (
    <>
      <span className="sm:hidden">{`${krw > 0 ? '+' : ''}${shortMoney(krw)}`}</span>
      <span className="hidden sm:inline">{formatSignedCurrency(krw)}</span>
    </>
  );
}

/**
 * 항목 | A월 | B월 | 차액 표. 버킷 요약과 항목별 그룹이 같이 쓴다.
 *
 * table-fixed: 내용에 따라 열폭이 정해지면 표마다 열이 어긋나 세로로 훑을 수 없다.
 * 네 열을 균등하게 고정해 페이지의 모든 표가 같은 격자 위에 놓인다.
 *
 * 모바일은 min-w 없이 화면폭을 4등분하고 금액을 축약해 가로 스크롤을 없앤다.
 * sm 이상에서만 min-w-[440px] — 정확 금액이 줄바꿈되지 않을 최소폭이다.
 */
function CompareTable({
  rows,
  fromMonth,
  toMonth,
  itemHeader = '항목',
  showTotals = true,
}: {
  rows: CompareTableRow[];
  fromMonth: string;
  toMonth: string;
  itemHeader?: string;
  showTotals?: boolean;
}) {
  // 잔액 섹션의 null은 "그 달 없던 항목"이라 합계에 0으로 들어간다(차액 계산과 같은 규칙).
  const sum = (pick: (row: CompareTableRow) => number | null) =>
    rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
  const fromTotal = sum((row) => row.fromKrw);
  const toTotal = sum((row) => row.toKrw);
  const deltaTotal = sum((row) => row.deltaKrw);

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-xs sm:min-w-[440px] sm:text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-xs font-medium text-text-muted">
            <th scope="col" className="py-2 pr-2 text-left sm:pr-3">
              {itemHeader}
            </th>
            <th scope="col" className="px-1.5 py-2 text-right tabular-nums sm:px-2">
              {fromMonth}
            </th>
            <th scope="col" className="px-1.5 py-2 text-right tabular-nums sm:px-2">
              {toMonth}
            </th>
            <th scope="col" className="py-2 pl-1.5 text-right sm:pl-2">
              차액
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-[var(--border)] last:border-b-0">
              <th scope="row" className="py-2.5 pr-2 text-left text-xs font-bold text-text-primary sm:pr-3 sm:text-sm">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  {/* 계좌명이 '15701059472' 같은 공백 없는 숫자열이면 줄바꿈이 안 돼 열을 넘는다. */}
                  <span className="min-w-0 break-words">{row.name}</span>
                  {/* 뱃지는 중립 회색. 파랑은 "신규"로, 코랄/블루는 손익으로 오독된다. */}
                  {row.badges?.map((badge) => (
                    <span key={badge} className={NEUTRAL_BADGE}>
                      {badge}
                    </span>
                  ))}
                </span>
              </th>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-text-secondary sm:px-2">
                <Amount krw={row.fromKrw} />
              </td>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-text-secondary sm:px-2">
                <Amount krw={row.toKrw} />
              </td>
              <td
                className={`whitespace-nowrap py-2.5 pl-2 text-right font-bold tabular-nums ${pnlClass(row.deltaKrw)}`}
              >
                <SignedAmount krw={row.deltaKrw} />
              </td>
            </tr>
          ))}
        </tbody>
        {showTotals && (
          <tfoot>
            <tr className="border-t-2 border-[var(--border)] text-sm font-bold">
              <th scope="row" className="py-2.5 pr-2 text-left text-text-secondary sm:pr-3">
                합계
              </th>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-text-primary sm:px-2">
                <Amount krw={fromTotal} />
              </td>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-text-primary sm:px-2">
                <Amount krw={toTotal} />
              </td>
              <td className={`whitespace-nowrap py-2.5 pl-1.5 text-right tabular-nums sm:pl-2 ${pnlClass(deltaTotal)}`}>
                <SignedAmount krw={deltaTotal} />
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/**
 * 표 한 덩이. 카드가 아니라 카드 안의 그룹이다 — 다섯 개를 각자 카드로 두면 같은 표가
 * 다섯 번 반복되며 페이지가 카드 무덤이 된다.
 */
function CompareGroup({
  title,
  hint,
  emptyText,
  rows,
  fromMonth,
  toMonth,
  separated,
}: {
  title: string;
  hint?: string;
  emptyText: string;
  rows: CompareTableRow[];
  fromMonth: string;
  toMonth: string;
  separated: boolean;
}) {
  return (
    <div className={separated ? 'mt-6 border-t border-[var(--border)] pt-6' : ''}>
      {/* 차액 합계는 표 하단 합계 행이 진다. 제목 옆에 또 적으면 같은 숫자가 두 번 보인다. */}
      <h3 className="text-sm font-bold text-text-primary sm:text-base">{title}</h3>

      {hint && (
        <div className="mt-3 flex gap-2 rounded-xl border border-[var(--border)] bg-bg-secondary px-3 py-2.5 text-xs leading-5 text-text-muted">
          <MdInfoOutline className="mt-0.5 shrink-0 text-sm" aria-hidden />
          <span>{hint}</span>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-text-muted">{emptyText}</p>
      ) : (
        <CompareTable rows={rows} fromMonth={fromMonth} toMonth={toMonth} />
      )}
    </div>
  );
}

/** 잔액 섹션(투자·기타)의 중립 뱃지. 취득·처분 정보가 없어 "신규/처분"으로 단정하지 않는다. */
function balanceBadges(row: { deleted: boolean; oneSidedOnly: boolean }): string[] {
  return [row.oneSidedOnly && '한쪽 달만 기록됨', row.deleted && '삭제됨'].filter(
    (badge): badge is string => typeof badge === 'string'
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
  }, [from, to, reloadKey]);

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
    router.replace(`/assets/compare?from=${earlier}&to=${later}`);
  };

  // 화면 간 이동은 헤더 메뉴가 이미 담당한다(/assets, /assets/compare, /analytics).
  // 픽커는 제목과 같은 줄에 둔다. 좁으면 wrap되는데 ml-auto라 그때도 오른쪽에 붙는다.
  const headerRow = (right?: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="hidden sm:flex min-w-0 items-center gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-text-secondary">
          <MdCompareArrows className="text-2xl" />
        </span>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight text-text-primary sm:text-3xl">월 비교</h1>
      </div>
      {right}
    </div>
  );

  const picker = from && to && (
    <div className="ml-auto flex items-center gap-2">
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
      <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
        {headerRow()}
        <section className={CARD}>
          <div className="text-base font-semibold text-text-primary">비교할 수 있는 달을 불러오지 못했습니다</div>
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
      <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
        {headerRow(
          <div className="ml-auto flex items-center gap-2">
            <div className="h-11 w-32 animate-pulse rounded-xl bg-bg-secondary" />
            <span className="text-text-muted" aria-hidden>
              →
            </span>
            <div className="h-11 w-32 animate-pulse rounded-xl bg-bg-secondary" />
          </div>
        )}
        <div className={`${CARD} h-[170px] animate-pulse`} />
        <div className={`${CARD} h-[280px] animate-pulse`} />
        <div className={`${CARD} h-[400px] animate-pulse`} />
      </div>
    );
  }

  if (months.length < 2) {
    return (
      <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
        {headerRow()}
        <section className={`${CARD} py-10 text-center`}>
          <div className="text-base font-semibold text-text-primary">비교할 월간 기록이 아직 부족합니다</div>
          <p className="mx-auto mt-2 max-w-[380px] break-keep text-sm leading-6 text-text-muted">
            비교에는 매달 말일에 저장된 자산만 씁니다. 두 달 이상 쌓이면 두 시점을 나란히 볼 수 있습니다. 그동안의 흐름은 연간 자산에서 볼 수 있습니다.
          </p>
          <Link href="/assets/year" className={`${ICON_BTN} mt-5 text-sm`}>
            연간 자산 보기
          </Link>
        </section>
      </div>
    );
  }

  const bucketTiles: CompareTableRow[] = data
    ? [
        { key: 'cash', name: '현금', ...data.buckets.cash },
        { key: 'investment', name: '투자', ...data.buckets.investment },
        { key: 'savings', name: '저축', ...data.buckets.savings },
        { key: 'other', name: '기타', ...data.buckets.other },
      ]
    : [];

  const balanceHint = (source: { deleted: boolean; oneSidedOnly: boolean }[]) =>
    [
      source.some((row) => row.oneSidedOnly) &&
        '한쪽 달에만 기록이 있는 항목은 신규 취득이나 처분으로 단정할 수 없어 그대로 표시합니다.',
      source.some((row) => row.deleted) && '삭제된 항목도 그달엔 보유했던 자산이라 포함합니다.',
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  // 수입·지출·저축은 그 달 한 달치 흐름, 투자·기타는 월말 잔액이다. 열 의미가 다르지만
  // 제목만으로 구분한다(보조설명 없이 가기로 결정).
  const compareGroups = data
    ? [
        {
          key: 'income',
          title: '수입',
          emptyText: '두 달 모두 카테고리가 지정된 수입이 없습니다.',
          rows: data.flows.income as CompareTableRow[],
        },
        {
          key: 'expense',
          title: '지출',
          emptyText: '두 달 모두 카테고리가 지정된 지출이 없습니다.',
          rows: data.flows.expense as CompareTableRow[],
        },
        {
          key: 'savings',
          title: '저축',
          emptyText: '두 달 모두 저축 이체가 없습니다.',
          rows: data.flows.savings as CompareTableRow[],
        },
        {
          key: 'investment',
          title: '투자',
          hint: balanceHint(data.rankings.investmentAccounts),
          emptyText: '두 달 모두 기록된 투자 계좌가 없습니다.',
          rows: data.rankings.investmentAccounts.map((row) => ({ ...row, badges: balanceBadges(row) })),
        },
        {
          key: 'other',
          title: '기타 자산',
          hint: balanceHint(data.rankings.otherItems),
          emptyText: '두 달 모두 기록된 기타 자산 항목이 없습니다.',
          rows: data.rankings.otherItems.map((row) => ({ ...row, badges: balanceBadges(row) })),
        },
      ]
    : [];

  return (
    <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
      {headerRow(picker)}

      {error ? (
        <section className={CARD}>
          {error.code ? (
            <>
              <div className="text-base font-semibold text-text-primary">
                {error.missingMonths?.length
                  ? `${error.missingMonths.map(fullMonthLabel).join(', ')}은 저장된 월간 기록이 없습니다`
                  : '이 두 달은 비교할 수 없습니다'}
              </div>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                월말 스냅샷이 있는 서로 다른 두 달만 비교할 수 있습니다. 오래된 링크로 들어오셨다면 아래로 다시 시작하세요.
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
          <div className={`${CARD} h-[170px] animate-pulse`} />
          <div className={`${CARD} h-[280px] animate-pulse`} />
          <div className={`${CARD} h-[400px] animate-pulse`} />
        </>
      ) : (
        // 재조회 중에도 스켈레톤으로 되돌아가지 않는다. 필터를 바꿀 때마다 화면이 무너지면 비교 자체가 불가능하다.
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {/* DESIGN.md 요약 카드 골격: 히어로 숫자 → 서브라인 → 구분선 → 라벨/값 행.
              앱의 대시보드 카드 4종이 같은 뼈대를 쓴다. */}
          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">총자산 차액</h2>

            <p
              className={`mt-3 tabular-nums text-2xl font-bold leading-none tracking-tight sm:text-3xl ${pnlClass(
                data.totalDeltaKrw
              )}`}
            >
              <span aria-hidden>
                {formatSignedCurrency(data.totalDeltaKrw)}
              </span>
              <span className="sr-only">
                {fullMonthLabel(data.from.month)} 대비 {fullMonthLabel(data.to.month)} 총자산
                {data.totalDeltaKrw >= 0 ? ' 증가 ' : ' 감소 '}
                {formatCurrency(Math.abs(data.totalDeltaKrw))}
              </span>
            </p>

            <p className="mt-1.5 text-xs text-text-muted">
              {/* 시작 총자산이 0이면 변화율이 무한대다. 숫자 대신 아예 뺀다. */}
              {data.from.totalAssetKrw !== 0 && (
                <span className={`font-medium tabular-nums ${pnlClass(data.totalDeltaKrw)}`}>
                  {signedPercent(data.totalDeltaKrw / data.from.totalAssetKrw)}
                </span>
              )}
              {data.from.totalAssetKrw !== 0 && ' · '}
              {monthGap(data.from.month, data.to.month)}개월 간격
            </p>

            <div className="mt-4 border-t border-[var(--border)] pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-muted">{fullMonthLabel(data.from.month)}</span>
                <span className="font-medium tabular-nums">{formatCurrency(data.from.totalAssetKrw)}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-text-muted">{fullMonthLabel(data.to.month)}</span>
                <span className="font-medium tabular-nums">{formatCurrency(data.to.totalAssetKrw)}</span>
              </div>
            </div>
          </section>

          <section className={CARD}>
            {/* 합계는 맨 위 총자산 차액과 같은 값이라 여기 또 적지 않는다. */}
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">종류별 비교</h2>
            {/* 합계 = 총자산이라 맨 위 3분할과 같은 숫자다. 여기선 뺀다. */}
            <CompareTable
              rows={bucketTiles}
              itemHeader="종류"
              showTotals={false}
              fromMonth={data.from.month}
              toMonth={data.to.month}
            />
          </section>

          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">항목별 비교</h2>

            <div className="mt-5">
              {compareGroups.map(({ key, ...group }, index) => (
                <CompareGroup
                  key={key}
                  {...group}
                  separated={index > 0}
                  fromMonth={data.from.month}
                  toMonth={data.to.month}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
