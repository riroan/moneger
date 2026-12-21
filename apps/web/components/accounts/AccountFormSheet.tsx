'use client';

import { useState } from 'react';
import { CurrencyInput } from '@/components/common';
import Sheet, { INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN } from './Sheet';
import { KIND_LABELS, KIND_ORDER, type Account, type AccountKind } from './types';

interface Props {
  /** 수정이면 계좌, 추가면 null */
  account: Account | null;
  /** 추가할 때 생활 계좌로 시작할지(빈 화면의 '생활 계좌 등록'에서 연다) */
  presetLiving?: boolean;
  /** 이미 생활 계좌가 있으면 추가 화면에서 생활 계좌 선택지를 숨긴다 */
  hasLiving: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export default function AccountFormSheet({ account, presetLiving = false, hasLiving, onClose, onSaved }: Props) {
  const isEdit = account !== null;
  const [name, setName] = useState(account?.name ?? '');
  const [institution, setInstitution] = useState(account?.institution ?? '');
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? (presetLiving ? 'CHECKING' : 'INSTALLMENT'));
  const [isLiving, setIsLiving] = useState(account?.isLiving ?? (presetLiving && !hasLiving));
  const [balance, setBalance] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!name.trim()) return setError('계좌 이름을 입력해 주세요');
    if (!isEdit && balance === '') return setError('지금 잔액을 입력해 주세요');
    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(isEdit ? `/api/accounts/${account.id}` : '/api/accounts', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? { name: name.trim(), institution: institution.trim() || null, kind }
            : { name: name.trim(), institution: institution.trim() || null, kind, isLiving, balance: Number(balance) }
        ),
      });
      if (res.ok) return onSaved();
      const json = await res.json().catch(() => ({}));
      setError(json.error || '저장하지 못했어요');
    } catch {
      setError('저장하지 못했어요');
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    if (!account) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/accounts/${account.id}`, { method: 'DELETE' });
      if (res.ok) return onSaved();
      setError('삭제하지 못했어요');
    } catch {
      setError('삭제하지 못했어요');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet
      title={isEdit ? '계좌 수정' : isLiving ? '생활 계좌 등록' : '계좌 추가'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {isSaving ? '저장 중...' : '저장'}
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
          Moneger의 잔액이 이 통장 잔액이 돼요. 지금 은행 앱에 찍힌 잔액을 넣으면 그 금액에서 시작해 내역 기록으로 움직이고,
          가끔 &lsquo;잔액 맞추기&rsquo;로 다시 맞추면 돼요.
        </p>
      )}

      <div className="mb-5">
        <label htmlFor="account-form-name" className={LABEL}>계좌 이름</label>
        <input
          id="account-form-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          placeholder={isLiving ? '예: 월급통장' : '예: 청년도약계좌'}
          className={INPUT}
        />
      </div>

      <div className="mb-5">
        <label htmlFor="account-form-institution" className={LABEL}>금융사 <span className="font-normal text-text-muted">(선택)</span></label>
        <input
          id="account-form-institution"
          type="text"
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
                className={`min-h-11 rounded-full border px-4 text-sm transition-colors cursor-pointer ${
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
            자산 구성비에서 입출금·파킹은 현금, 예금·적금은 저축으로 셉니다.
          </p>
        </div>
      )}

      {!isEdit && (
        <div>
          <label htmlFor="account-form-balance" className={LABEL}>지금 잔액</label>
          <CurrencyInput id="account-form-balance" value={balance} onChange={setBalance} placeholder="은행 앱에 찍힌 금액" />
        </div>
      )}

      {isEdit && (
        <div className="pt-2">
          {confirmDelete ? (
            <div className="rounded-[12px] border border-accent-coral/30 bg-accent-coral/10 p-3">
              <p className="text-sm text-text-primary">
                {account.isLiving
                  ? '생활 계좌를 지우면 잔액이 다시 내역 기록만으로 계산돼요.'
                  : '계좌를 지우면 자산에서 빠지고, 연결된 저축 목표는 연결만 풀려요.'}
              </p>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={remove}
                  disabled={isSaving}
                  className="min-h-11 rounded-lg bg-accent-coral/15 px-4 text-sm text-accent-coral cursor-pointer"
                >
                  삭제
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-11 px-3 text-sm text-text-muted cursor-pointer"
                >
                  그대로 두기
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-11 text-sm text-text-muted hover:text-accent-coral transition-colors cursor-pointer"
            >
              계좌 삭제
            </button>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-xs text-accent-coral mt-4">{error}</p>}
    </Sheet>
  );
}
