import { percentText } from '@/lib/utils/percent';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import type { MonthlyAssetReport } from './monthly-asset.service';
import { formatMonthKey, kstMonthKey } from '@/lib/utils/asset-month';
import { comparedTo, moreOrLess } from '@/lib/utils/percent';

export type AiSummarySource = 'ai' | 'template';

export interface AiFactsDTO {
  month: string;
  monthLabel: string;
  totalAssetText: string;
  totalAssetIsZero: boolean;
  totalMomText: string | null;
  allocationText: string;
  allocationChangeText: string | null;
  dominantAllocationText: string | null;
  monthlyFlowText: string;
  netCashFlowText: string;
  expenseBudgetText: string | null;
  expenseMomText: string | null;
  savingsRateText: string | null;
  savingsRateChangeText: string | null;
  emergencyMonthsText: string | null;
  investmentPnlText: string | null;
  investmentChangeText: string | null;
  changeDriversText: string | null;
  strongestSignalText: string | null;
  insightCandidates: string[];
  dataQualityText: string;
  inProgressText: string | null;
}

/** 글의 여섯 항목. 화면(AiSummaryText)은 첫 항목만 펼쳐 보이고 나머지는 접어 둔다 */
const SECTIONS = ['한 줄 요약', '핵심 변화', '지출', '잘한 점', '살펴볼 점', '다음 달에 볼 것'];

export interface AiMessage {
  role: 'system' | 'user';
  content: string;
}

function krw(value: number): string {
  return formatCurrency(Math.round(Number.isFinite(value) ? value : 0));
}

function signedKrw(value: number): string {
  return value === 0 ? krw(0) : formatSignedCurrency(Math.round(value));
}

// 비율은 화면과 같은 글자로 — 한 줄 평만 '41.7%'이면 바로 위 구성비의 '42%'와 다른 숫자로 읽힌다
function ratio(value: number): string {
  return percentText(value);
}

function percentagePoint(value: number): string {
  return `${percentText(value, { signed: true })}p`;
}

function monthLabel(month: string): string {
  const [year, rawMonth] = month.split('-');
  return `${year}년 ${Number(rawMonth)}월`;
}

/** 앞 달과 견주는 말: '5월보다'. 지난 달의 글을 나중에 읽어도 어느 달과 견줬는지 알 수 있게 */
function thanPreviousMonth(month: string): string {
  const rawMonth = Number(month.split('-')[1]);
  return `${rawMonth === 1 ? 12 : rawMonth - 1}월보다`;
}

function currentMonthText(now: Date): string {
  return formatMonthKey(kstMonthKey(now));
}

function rankLabel(priority: number): string {
  if (priority >= 90) return '핵심';
  if (priority >= 70) return '중요';
  return '보조';
}

function previousSnapshot(report: MonthlyAssetReport): MonthlyAssetReport['snapshots'][number] | null {
  const currentIndex = report.snapshots.findIndex((snapshot) => snapshot.month === report.current.month);
  if (currentIndex > 0) return report.snapshots[currentIndex - 1];
  return report.snapshots.filter((snapshot) => snapshot.month < report.current.month).at(-1) ?? null;
}

export function buildAiFacts(report: MonthlyAssetReport, now = new Date()): AiFactsDTO {
  const current = report.current;
  const previous = previousSnapshot(report);
  const than = thanPreviousMonth(current.month);
  const netOperatingFlow = current.monthlyIncomeKrw - current.monthlyExpenseKrw;
  const afterSavingsCashFlow = netOperatingFlow - current.monthlySavingsKrw;
  // 연결하거나 끊은 증권 계좌에 들어 있던 돈은 벌거나 잃은 돈이 아니다
  const connected = report.report.investment.connectedKrw ?? 0;
  const investmentChange = (report.report.investment.monthlyChangeKrw ?? current.investmentChangeKrw ?? 0) - connected;
  const registered = (report.report.accountAdjustmentKrw ?? 0) + (report.report.newGoalKrw ?? 0) + (report.report.deletedGoalKrw ?? 0);
  // 자산 화면의 '변화 원인'과 같은 기준. 저축은 자리를 옮긴 돈이라 총자산을 바꾸지 않는다
  const otherAdjustment =
    current.totalMomDelta == null
      ? null
      : current.totalMomDelta - (netOperatingFlow + investmentChange + connected + registered + report.report.lateEntryKrw);
  const allocationItems = [
    { label: '현금', ratio: current.cashRatio, previousRatio: previous?.cashRatio, value: current.cashKrw },
    { label: '투자', ratio: current.investmentRatio, previousRatio: previous?.investmentRatio, value: current.investmentKrw },
    { label: '저축', ratio: current.savingsRatio, previousRatio: previous?.savingsRatio, value: current.savingsKrw },
    { label: '기타', ratio: current.otherRatio, previousRatio: previous?.otherRatio, value: current.otherKrw },
  ];
  const dominant = allocationItems
    .filter((item) => item.value > 0)
    .sort((a, b) => b.ratio - a.ratio)[0] ?? null;
  const allocationChanges =
    previous == null
      ? []
      : allocationItems
          .map((item) => ({ label: item.label, delta: item.ratio - (item.previousRatio ?? 0) }))
          .filter((item) => Math.round(Math.abs(item.delta)) > 0)
          .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
          .slice(0, 2);
  const driverItems =
    current.totalMomDelta == null
      ? []
      : [
          { label: '수입-지출', value: netOperatingFlow },
          { label: '투자 변동', value: investmentChange },
          { label: '증권 계좌 연결', value: connected },
          { label: '잔액 맞춤·등록·삭제', value: registered },
          { label: '뒤늦게 적은 내역', value: report.report.lateEntryKrw },
          { label: '기타 변동', value: otherAdjustment ?? 0 },
        ].filter((item) => item.value !== 0);
  const strongestDriver = driverItems.sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0] ?? null;
  // 진행 중인 달은 앞 달의 같은 날까지와 견준 값이다
  const { previousFlow, flowSoFar } = report.report;
  const thanSameDay = current.month === currentMonthText(now) ? than.replace('보다', ' 이맘때보다') : than;
  const previousSavingsRate =
    previousFlow && previousFlow.incomeKrw > 0 ? (previousFlow.savingsKrw / previousFlow.incomeKrw) * 100 : null;
  const savingsRateChange =
    flowSoFar.incomeKrw <= 0 || previousSavingsRate == null
      ? null
      : (flowSoFar.savingsKrw / flowSoFar.incomeKrw) * 100 - previousSavingsRate;
  const expenseBudgetRemaining =
    report.report.expenseBudgetUsedPercent == null || report.report.expenseBudgetKrw <= 0
      ? null
      : report.report.expenseBudgetKrw - report.report.expenseBudgetSpentKrw;
  const insightCandidates: Array<{ priority: number; text: string }> = [];
  if (current.totalMomDelta != null && current.totalMomPercent != null) {
    insightCandidates.push({
      priority: current.totalMomDelta < 0 ? 86 : 78,
      text: `총자산이 ${than} ${krw(Math.abs(current.totalMomDelta))} ${current.totalMomDelta >= 0 ? '늘었습니다' : '줄었습니다'}`,
    });
  }
  if (strongestDriver != null) {
    insightCandidates.push({
      priority: 82,
      text: `총자산을 가장 크게 바꾼 것은 ${strongestDriver.label} ${signedKrw(strongestDriver.value)}입니다`,
    });
  }
  if (afterSavingsCashFlow < 0) {
    insightCandidates.push({
      priority: 94,
      text: `저축하고 남은 돈이 ${signedKrw(afterSavingsCashFlow)}로 모자랐습니다`,
    });
  } else if (afterSavingsCashFlow > 0) {
    insightCandidates.push({
      priority: 67,
      text: `저축하고도 ${krw(afterSavingsCashFlow)}이 남았습니다`,
    });
  }
  if (report.report.expenseBudgetUsedPercent != null && expenseBudgetRemaining != null) {
    if (report.report.expenseBudgetUsedPercent > 100) {
      insightCandidates.push({
        priority: 96,
        text: `예산을 ${krw(Math.abs(expenseBudgetRemaining))} 넘겼습니다`,
      });
    } else if (report.report.expenseBudgetUsedPercent >= 90) {
      insightCandidates.push({
        priority: 88,
        text: `예산의 ${report.report.expenseBudgetUsedPercent}%를 써서 ${krw(expenseBudgetRemaining)}이 남았습니다`,
      });
    } else {
      insightCandidates.push({
        priority: 58,
        text: `예산의 ${report.report.expenseBudgetUsedPercent}%를 썼습니다`,
      });
    }
  }
  // 꺼낸 돈이 더 많은 달의 '저축률은 -12%'는 savingsRateText처럼 말하지 않는다
  if (report.report.savingsRate != null && report.report.savingsRate >= 0) {
    const savingsRateSignal =
      savingsRateChange == null || Math.round(Math.abs(savingsRateChange)) === 0 ? '' : `, ${thanSameDay} ${percentagePoint(savingsRateChange)}`;
    insightCandidates.push({
      priority: report.report.savingsRate < 15 ? 85 : report.report.savingsRate >= 30 ? 74 : 62,
      text: `저축률은 ${ratio(report.report.savingsRate)}${savingsRateSignal}입니다`,
    });
  }
  if (report.report.emergencyMonths != null) {
    insightCandidates.push({
      priority: report.report.emergencyMonths < 3 ? 90 : report.report.emergencyMonths < 6 ? 76 : 52,
      text: `지금 현금으로 최근처럼 쓰면 ${report.report.emergencyMonths.toFixed(1)}개월 지낼 수 있습니다`,
    });
  }
  if (allocationChanges.length > 0) {
    insightCandidates.push({
      priority: 64,
      text: `자산 비중은 ${allocationChanges.map((item) => `${item.label} ${percentagePoint(item.delta)}`).join(', ')} 달라졌습니다`,
    });
  }
  if (report.report.investment.monthlyChangeKrw != null && report.report.investment.monthlyChangeKrw !== 0) {
    insightCandidates.push({
      priority: 61,
      text: `투자 자산은 한 달 동안 ${signedKrw(report.report.investment.monthlyChangeKrw)} 움직였습니다`,
    });
  }
  const topInsights = insightCandidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 5)
    .map((item) => `[${rankLabel(item.priority)}] ${item.text}`);
  const qualityFlags = [
    current.stored ? '저장된 월말 스냅샷 기반' : '실시간 계산 기반',
    `데이터 상태 ${current.sourceStatus}`,
  ];

  return {
    month: current.month,
    monthLabel: monthLabel(current.month),
    totalAssetText: krw(current.totalAssetKrw),
    totalAssetIsZero: current.totalAssetKrw <= 0,
    totalMomText:
      current.totalMomDelta == null || current.totalMomPercent == null
        ? null
        : `${signedKrw(current.totalMomDelta)} (${current.totalMomPercent > 0 ? '+' : ''}${ratio(current.totalMomPercent)})`,
    allocationText: allocationItems.map((item) => `${item.label} ${ratio(item.ratio)}`).join(', '),
    allocationChangeText:
      allocationChanges.length === 0
        ? null
        : allocationChanges.map((item) => `${item.label} ${percentagePoint(item.delta)}`).join(', '),
    dominantAllocationText: dominant ? `${dominant.label} ${ratio(dominant.ratio)}` : null,
    monthlyFlowText: `수입 ${krw(current.monthlyIncomeKrw)}, 지출 ${krw(current.monthlyExpenseKrw)}, 저축 ${krw(current.monthlySavingsKrw)}`,
    netCashFlowText: `저축 전 ${signedKrw(netOperatingFlow)}, 저축 후 ${signedKrw(afterSavingsCashFlow)}`,
    expenseBudgetText:
      expenseBudgetRemaining == null
        ? null
        : `예산 ${krw(report.report.expenseBudgetKrw)} 중 ${report.report.expenseBudgetUsedPercent}%를 썼고 ${
            expenseBudgetRemaining >= 0 ? `${krw(expenseBudgetRemaining)}이 남았습니다` : `${krw(Math.abs(expenseBudgetRemaining))}을 넘겼습니다`
          }`,
    expenseMomText:
      report.report.expenseMomPercent == null ? null : `지출은 ${comparedTo(thanSameDay.slice(0, -2), report.report.expenseMomPercent)} ${moreOrLess(report.report.expenseMomPercent)}`,
    // 넣은 돈보다 꺼낸 돈이 많은 달을 '-20%를 저축했다'고 하지 않는다
    savingsRateText: report.report.savingsRate == null || report.report.savingsRate < 0 ? null : ratio(report.report.savingsRate),
    savingsRateChangeText: savingsRateChange == null || report.report.savingsRate! < 0 ? null : `${thanSameDay} ${percentagePoint(savingsRateChange)}`,
    emergencyMonthsText:
      report.report.emergencyMonths == null ? null : `${report.report.emergencyMonths.toFixed(1)}개월`,
    investmentPnlText:
      current.investmentKrw <= 0 ? null : signedKrw(report.report.investment.unrealizedPnlKrw),
    investmentChangeText:
      report.report.investment.monthlyChangeKrw == null ? null : signedKrw(investmentChange),
    changeDriversText:
      driverItems.length === 0
        ? null
        : driverItems.map((item) => `${item.label} ${signedKrw(item.value)}`).join(', '),
    strongestSignalText:
      strongestDriver == null
        ? null
        : `총자산을 가장 크게 바꾼 것은 ${strongestDriver.label} ${signedKrw(strongestDriver.value)}입니다`,
    insightCandidates: topInsights,
    dataQualityText: qualityFlags.join(', '),
    inProgressText:
      current.month === currentMonthText(now) ? '이 달은 아직 끝나지 않아 오늘까지의 숫자다' : null,
  };
}

export function buildMessages(facts: AiFactsDTO): AiMessage[] {
  const factLines = [
    `대상 월: ${facts.monthLabel}`,
    `총자산: ${facts.totalAssetText}`,
    facts.totalMomText ? `앞 달과 비교: ${facts.totalMomText}` : '앞 달과 비교: 데이터 없음',
    `자산 배분: ${facts.allocationText}`,
    facts.allocationChangeText ? `구성비 변화: ${facts.allocationChangeText}` : '구성비 변화: 데이터 없음',
    `월간 흐름: ${facts.monthlyFlowText}`,
    `남은 돈: ${facts.netCashFlowText}`,
    facts.expenseBudgetText ? `예산: ${facts.expenseBudgetText}` : '예산: 데이터 없음',
    facts.expenseMomText ? facts.expenseMomText : '지출을 앞 달과 비교: 데이터 없음',
    facts.savingsRateText ? `저축률: ${facts.savingsRateText}` : '저축률: 데이터 없음',
    facts.savingsRateChangeText ? `저축률 변화: ${facts.savingsRateChangeText}` : '저축률 변화: 데이터 없음',
    facts.emergencyMonthsText ? `비상금 여력: ${facts.emergencyMonthsText}` : '비상금 여력: 데이터 없음',
    facts.investmentPnlText ? `투자 평가손익: ${facts.investmentPnlText}` : '투자 평가손익: 데이터 없음',
    facts.investmentChangeText ? `투자 월간 변화: ${facts.investmentChangeText}` : '투자 월간 변화: 데이터 없음',
    facts.changeDriversText ? `총자산 변화 기여: ${facts.changeDriversText}` : '총자산 변화 기여: 데이터 없음',
    facts.strongestSignalText ? `가장 큰 신호: ${facts.strongestSignalText}` : '가장 큰 신호: 데이터 없음',
    facts.insightCandidates.length > 0 ? `해석 후보: ${facts.insightCandidates.join(' / ')}` : '해석 후보: 데이터 없음',
    `데이터 품질: ${facts.dataQualityText}`,
    facts.inProgressText,
  ].filter(Boolean);

  return [
    {
      role: 'system',
      content:
        [
          '당신은 개인 자산 관리 전문 AI 어시스턴트입니다.',
          '목표:',
          '- 사용자의 자산 현황을 객관적으로 분석한다.',
          '- 데이터에 근거한 내용만 말한다.',
          '- 없는 사실을 추측하지 않는다.',
          '- 투자, 대출, 보험 등에 대해 확정적인 조언을 하지 않는다.',
          '- 이해하기 쉬운 한국어로 작성한다.',
          '',
          '항상 친절하지만 과장하지 않는다.',
          '모든 계산은 애플리케이션에서 완료된 값이라고 가정하세요.',
          '아래 이미 계산된 사실만 사용하고, 새로운 숫자를 만들지 마라.',
          '화면과 같은 말을 쓴다: 소비가 아니라 지출, 전월이 아니라 "5월보다"처럼 달 이름, 현금흐름이 아니라 남은 돈.',
          '비율이나 증감률을 새로 계산하지 말고 제공된 데이터를 기반으로 해석만 수행하세요.',
          '데이터에 없는 내용은 추측하지 말고, 필요하면 변화의 원인을 가능성으로 표현하라.',
          '매수, 매도, 갈아타기, 비중 조정 등 투자 행동을 지시하지 마라.',
        ].join('\n'),
    },
    {
      role: 'user',
      content: [
        '아래 데이터를 분석하여 사용자가 이해하기 쉬운 월간 자산 리포트를 작성해주세요.',
        '데이터 없음 항목은 강조하지 마세요.',
        '',
        '응답 형식 — 제목은 아래 그대로 한 줄에 쓰고, 다음 줄에 한두 문장으로 짧게. 제목을 문장에서 되풀이하지 않는다.',
        ...SECTIONS.map((title, i) => `${i + 1}. ${title}`),
        '',
        '데이터',
        factLines.map((line) => `- ${line}`).join('\n'),
      ].join('\n'),
    },
  ];
}

const sections = (bodies: string[]) => SECTIONS.map((title, i) => `${i + 1}. ${title}\n${bodies[i]}`).join('\n\n');

export function templateSummary(facts: AiFactsDTO): string {
  if (facts.totalAssetIsZero) {
    return sections([
      `${facts.monthLabel}에는 등록된 자산이 없어 아직 할 말이 적습니다.`,
      '견줄 자산 기록이 없습니다.',
      '수입과 지출을 적으면 흐름을 보여줍니다.',
      '기록이 쌓이면 보여줍니다.',
      '기록이 적어 아직 짚을 것이 없습니다.',
      '총자산, 지출, 저축률',
    ]);
  }

  const [first, second] = facts.insightCandidates.map((candidate) => candidate.replace(/^\[[^\]]+\]\s*/, ''));
  const noComparison = '앞 달과 견줄 기록은 아직 없습니다';
  const positive = facts.savingsRateText
    ? `수입의 ${facts.savingsRateText}를 저축했습니다${facts.savingsRateChangeText ? ` (${facts.savingsRateChangeText})` : ''}.`
    : facts.emergencyMonthsText
      ? `지금 현금으로 ${facts.emergencyMonthsText} 지낼 수 있습니다.`
      : '기록이 더 쌓이면 보여줍니다.';
  // '보조'로 매긴 것은 걱정할 숫자가 아니다(비상금 8개월 등)
  const caution = facts.insightCandidates
    .find((candidate) => !candidate.startsWith('[보조]') && /(넘겼|줄었|모자랐|지낼 수)/.test(candidate))
    ?.replace(/^\[[^\]]+\]\s*/, '');
  const spending = [facts.expenseBudgetText, facts.expenseMomText].filter(Boolean).map((text) => `${text}.`).join(' ');

  return sections([
    `${facts.monthLabel} 총자산은 ${facts.totalAssetText}입니다. ${first ?? noComparison}.`,
    `${second ?? facts.strongestSignalText ?? noComparison}.`,
    spending || '정해 둔 예산이 없습니다.',
    positive,
    caution ? `${caution}.` : '눈에 띄게 나빠진 숫자는 없습니다.',
    '예산 사용률, 저축하고 남은 돈, 자산 비중이 어떻게 달라지는지 확인해보세요.',
  ]);
}

const PRESCRIPTIVE_PATTERN =
  /(매수|매도|팔아|파세요|팔고|사세요|사야|사라|갈아타|비중\s*조정|추천|투자하세요|옮기세요|줄이세요|늘리세요|확대하세요|축소하세요|정리하세요|진입하세요)/;

export function sanitize(text: string): { ok: boolean; text: string } {
  const normalized = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
  if (!normalized) return { ok: false, text: '' };
  if (PRESCRIPTIVE_PATTERN.test(normalized)) return { ok: false, text: normalized };
  if (/(\*\*|__|```|^#{1,6}\s|(?:^|\n)[-*]\s)/m.test(normalized)) return { ok: false, text: normalized };
  const englishWords = normalized.match(/[A-Za-z]{3,}/g) ?? [];
  if (englishWords.length > 10) return { ok: false, text: normalized };

  return { ok: true, text: normalized };
}
