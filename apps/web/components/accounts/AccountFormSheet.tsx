'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError } from '@/components/common';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import Sheet, { saveLabel } from '@/components/common/Sheet';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/common/button-class';
import { INPUT, LABEL } from '@/components/common/field-class';
import { KIND_LABELS, KIND_ORDER, type Account, type AccountKind } from './types';
import { useSave } from '@/hooks/useSave';
import { saveItem, unwrap } from '@/lib/client/post-once';

interface Props {
  /** 수정이면 계좌, 추가면 null */
  account: Account | null;
  /** 추가할 때 생활 계좌로 시작할지(빈 화면의 '생활 계좌 등록'에서 연다) */
  presetLiving?: boolean;
  /** 이미 생활 계좌가 있으면 추가 화면에서 생활 계좌 선택지를 숨긴다 */
  hasLiving: boolean;
  /** 내역 기록만으로 쌓은 지금 잔액 — 생활 계좌를 등록할 때 바뀌는 폭을 미리 보여 준다 */
  recordedNow: number | null;
  /** 이번 달 남은 날짜로 넣어 둔 예정 내역. 홈 잔액은 월말 기준이라 이만큼 다르다 */
  scheduled: number;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}

/** 금액 칸 아래라 저장 줄에 가렸다. 처음 나올 때만 — 그 자리에 바로 쓴 ref는 글자를 칠 때마다 불려 이름 칸이 밀려났다 */
const showOnce = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'nearest' });

export default function AccountFormSheet({ account, presetLiving = false, hasLiving, recordedNow, scheduled, onClose, onSaved }: Props) {
  const isEdit = account !== null;
  const [name, setName] = useState(account?.name ?? '');
  const [institution, setInstitution] = useState(account?.institution ?? '');
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? (presetLiving ? 'CHECKING' : 'INSTALLMENT'));
  const [isLiving, setIsLiving] = useState(account?.isLiving ?? (presetLiving && !hasLiving));
  const [balance, setBalance] = useState('');
  const { isSaving, error, save: runSave } = useSave(onClose);
  const [nameError, setNameError] = useState('');
  const [balanceError, setBalanceError] = useState('');

  const save = async () => {
    const hasName = !!name.trim();
    const hasBalance = isEdit || balance !== '';
    if (!hasName) setNameError('계좌 이름을 입력해주세요');
    if (!hasBalance) setBalanceError('지금 잔액을 입력해주세요');
    if (!hasName || !hasBalance) return;
    await runSave(async () => {
      await unwrap(await saveItem('/api/accounts', account, {
        name: name.trim(),
        institution: institution.trim() || null,
        kind,
        ...(!isEdit && { isLiving, balance: Number(balance) }),
      }));
      await onSaved();
    }, isEdit ? '계좌를 수정하지 못했습니다' : '계좌를 추가하지 못했습니다', isEdit ? undefined : '계좌를 추가했습니다');
  };

  return (
    <Sheet
      error={error}
      title={isEdit ? '계좌 수정' : isLiving ? '생활 계좌 등록' : '계좌 추가'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving, !isEdit)}
          </button>
        </>
      }
    >
      {!isEdit && !hasLiving && (
        <div role="group" aria-label="계좌 역할" className="grid grid-cols-2 gap-2 mb-5">
          {[
            { living: true, title: '생활 계좌', desc: '월급·카드값 통장' },
            { living: false, title: '보관 계좌', desc: '예금·적금·파킹' },
          ].map((opt) => (
            <button
              key={opt.title}
              type="button"
              aria-pressed={isLiving === opt.living}
              onClick={() => {
                setIsLiving(opt.living);
                setBalance((prev) => prev.replace('-', ''));
                if (opt.living) setKind('CHECKING');
              }}
              className={`min-h-11 rounded-[12px] border p-3 text-left transition-colors cursor-pointer ${
                isLiving === opt.living
                  ? 'border-accent-blue bg-accent-blue/15'
                  : 'border-[var(--border)] bg-bg-secondary hover:bg-bg-card-hover'
              }`}
            >
              <span className="block text-sm font-semibold text-text-primary">{opt.title}</span>
              <span className="block text-xs text-text-muted mt-0.5">{opt.desc}</span>
            </button>
          ))}
        </div>
      )}

      {isLiving && !isEdit && (
        <p className="text-xs text-text-muted -mt-2 mb-5 leading-relaxed">
          Moneger의 잔액이 이 통장 잔액이 됩니다. 지금 은행 앱에 찍힌 잔액을 넣으면 그 금액에서 시작해 내역 기록으로 움직이고,
          가끔 &lsquo;잔액 맞추기&rsquo;로 다시 맞추면 됩니다.
        </p>
      )}

      <div className="mb-5">
        <label htmlFor="account-form-name" className={LABEL}>계좌 이름</label>
        <input
          id="account-form-name"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameError('');
          }}
          maxLength={30}
          placeholder={isLiving ? '예: 월급통장' : '예: 청년도약계좌'}
          autoFocus={!isEdit && hasLiving}
          aria-invalid={!!nameError}
          className={INPUT}
        />
        {nameError && <FieldError>{nameError}</FieldError>}
      </div>

      <div className="mb-5">
        <label htmlFor="account-form-institution" className={LABEL}>금융사 <span className="font-normal text-text-muted">(선택)</span></label>
        <input
          id="account-form-institution"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={institution}
          onChange={(e) => setInstitution(e.target.value)}
          maxLength={30}
          placeholder="예: 국민은행"
          className={INPUT}
        />
      </div>

      {!isLiving && (
        <div className="mb-5">
          <span id="account-form-kind" className={LABEL}>종류</span>
          <div role="group" aria-labelledby="account-form-kind" className="flex flex-wrap gap-2">
            {KIND_ORDER.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
                  kind === k
                    ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
                    : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                }`}
              >
                {KIND_LABELS[k]}
              </button>
            ))}
          </div>
          <p className="text-xs text-text-muted mt-2">
            자산 구성비에서 입출금·파킹은 현금, 예금·적금은 저축으로 셉니다
            {hasLiving && !account?.isLiving && kind === 'CHECKING' && '. 생활 계좌가 이미 있어 이 통장은 보관 계좌로 들어갑니다. 잔액은 직접 갱신합니다.'}
          </p>
        </div>
      )}

      {!isEdit && (
        <div>
          <label htmlFor="account-form-balance" className={LABEL}>지금 잔액</label>
          <CurrencyInput
            id="account-form-balance"
            value={balance}
            onChange={(value) => {
              setBalance(value);
              setBalanceError('');
            }}
            hasError={!!balanceError}
            placeholder="은행 앱의 금액"
            // 역할을 바꾸면 부호도 처음부터 — 보관 계좌는 0보다 작을 수 없다
            key={String(isLiving)}
            allowNegative={isLiving}
          />
          {balanceError && <FieldError>{balanceError}</FieldError>}
          {isLiving && recordedNow !== null && balance !== '' && (
            // 첫 맞추기 — 저장하면 홈 잔액이 이 금액으로 바뀌므로 차이를 미리 보여 준다
            <div ref={showOnce} className="mt-3 rounded-[12px] bg-bg-secondary p-3 text-xs" aria-live="polite">
              <div className="flex justify-between gap-3">
                <span className="text-text-muted">지금 Moneger 잔액(내역 기록)</span>
                <span className="tabular-nums text-text-secondary">{formatCurrency(recordedNow)}</span>
              </div>
              <div className="flex justify-between gap-3 mt-1.5 font-semibold">
                <span className="text-text-primary">차이(보정)</span>
                <span className="tabular-nums text-text-primary">{formatSignedCurrency(Number(balance) - recordedNow)}</span>
              </div>
              <p className="mt-2 text-text-muted leading-relaxed">
                저장하면 홈 잔액이 {scheduled === 0 ? formatCurrency(Number(balance)) : `이번 달 예정 내역까지 반영해 ${formatCurrency(Number(balance) + scheduled)}`}이 됩니다. 차이는 수입·지출 통계에 잡히지 않습니다.
              </p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
