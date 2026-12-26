'use client';

import { useId, useState } from 'react';
import { FieldError, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, Segmented, Sheet, SwitchRow, saveLabel } from '@/components/common';
import { useSave } from '@/hooks/useSave';
import { postOnce, send, unwrap } from '@/lib/client/post-once';
import { SYNC_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import { brokerName } from '@/lib/utils/broker-name';

export type Broker = 'KIS' | 'TOSS';

interface ConnectBrokerSheetProps {
  /** 아직 연결하지 않은 증권사 */
  brokers: Broker[];
  onClose: () => void;
  onSaved: (connectionId: string) => void;
}

/** 한국투자증권 계좌번호: 종합계좌 8자리와 상품코드 2자리. 상품코드를 빼면 01로 본다 */
const ACCOUNT_NO = /^\d{8}(-?\d{2})?$/;

/** 증권사 연결. 키를 적고, 저장하기 전에 맞는 키인지 확인해 볼 수 있다 */
export default function ConnectBrokerSheet({ brokers, onClose, onSaved }: ConnectBrokerSheetProps) {
  const [broker, setBroker] = useState<Broker>(brokers[0]);
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [accountSeq, setAccountSeq] = useState('');
  const [label, setLabel] = useState('');
  const [paper, setPaper] = useState(false);
  const testing = useSave();
  const saving = useSave(onClose);
  const isBusy = testing.isSaving || saving.isSaving;
  const error = testing.error || saving.error;
  const clearErrors = () => {
    testing.setError('');
    saving.setError('');
  };
  const [isVerified, setIsVerified] = useState(false);
  /** 빈 칸으로 저장이나 테스트를 누른 뒤 */
  const [isMissingShown, setIsMissingShown] = useState(false);

  const credentials =
    broker === 'KIS'
      ? { appKey, appSecret, accountNo: accountNo.trim(), paper }
      : { clientId, clientSecret, accountSeq: accountSeq || undefined };
  const isFilled = broker === 'KIS' ? !!(appKey && appSecret && accountNo) : !!(clientId && clientSecret);
  // 증권사는 열쇠만 확인해서, 계좌번호가 틀려도 '연결을 확인했습니다' 뒤에 잔고만 오지 않았다
  const accountNoError = !accountNo ? '계좌번호를 입력해주세요' : ACCOUNT_NO.test(accountNo.trim()) ? undefined : '숫자 8자리와 2자리로 입력해주세요 (예: 12345678-01)';
  const isReadyToSend = isFilled && (broker !== 'KIS' || !accountNoError);
  const missing = (value: string, message: string) => (isMissingShown && !value ? message : undefined);

  /** 키를 고치면 앞의 확인 결과는 더 맞지 않는다 */
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setIsVerified(false);
    clearErrors();
  };

  const isReady = () => {
    setIsMissingShown(!isReadyToSend);
    setIsVerified(false);
    clearErrors();
    return isReadyToSend;
  };

  const test = () => {
    if (!isReady()) return;
    void testing.save(async () => {
      // 적는 것이 아니므로 다른 탭에 알리는 send를 쓰지 않는다
      await unwrap(
        await fetch('/api/brokerage/connections/test', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ broker, credentials }),
          signal: withTimeLimit(SYNC_LIMIT_MS),
        })
      );
      setIsVerified(true);
    }, '연결을 확인하지 못했습니다');
  };

  const save = () => {
    if (isBusy || !isReady()) return;
    void saving.save(async () => {
      const { id } = await unwrap<{ id: string }>(
        // 서버가 증권사에 키를 확인하고 답한다. 먼저 놓으면 연결됐는데 실패로 보인다
        await postOnce('/api/brokerage/connections', { broker, label: label || null, credentials }, SYNC_LIMIT_MS)
      );
      onSaved(id);
    }, '증권사를 연결하지 못했습니다');
  };

  return (
    <Sheet
      title="증권사 연결"
      sub="조회만 하고, 키는 암호화해 저장합니다"
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      error={error}
      footer={
        <>
          <button type="button" className={SECONDARY_BTN} disabled={isBusy} onClick={test}>
            {testing.isSaving ? '확인 중…' : '연결 테스트'}
          </button>
          <button type="submit" className={PRIMARY_BTN} disabled={isBusy}>
            {saveLabel(saving.isSaving)}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {brokers.length > 1 && (
          <Segmented
            label="연결할 증권사"
            options={brokers.map((item) => ({ value: item, label: brokerName(item) }))}
            value={broker}
            onChange={(next) => {
              setBroker(next);
              setIsVerified(false);
              setIsMissingShown(false);
              clearErrors();
            }}
          />
        )}
        {/* 사용자가 증권사 발급 화면과 맞춰 볼 수 있게 원래 이름을 괄호로 남긴다 */}
        {broker === 'KIS' ? (
          <>
            <Field label="앱 키" note="App Key" value={appKey} onChange={edit(setAppKey)} error={missing(appKey, '앱 키를 입력해주세요')} />
            <Field label="앱 시크릿" note="App Secret" value={appSecret} onChange={edit(setAppSecret)} error={missing(appSecret, '앱 시크릿을 입력해주세요')} type="password" />
            <Field label="계좌번호" value={accountNo} onChange={edit(setAccountNo)} error={isMissingShown ? accountNoError : undefined} placeholder="12345678-01" />
            <SwitchRow
              label="모의투자 계좌"
              checked={paper}
              onChange={(next) => {
                setPaper(next);
                setIsVerified(false);
              }}
            />
          </>
        ) : (
          <>
            <Field label="클라이언트 ID" note="client_id" value={clientId} onChange={edit(setClientId)} error={missing(clientId, '클라이언트 ID를 입력해주세요')} />
            <Field label="클라이언트 시크릿" note="client_secret" value={clientSecret} onChange={edit(setClientSecret)} error={missing(clientSecret, '클라이언트 시크릿을 입력해주세요')} type="password" />
            <Field label="계좌 순번" note="accountSeq, 선택" value={accountSeq} onChange={edit(setAccountSeq)} placeholder="비워 두면 첫 번째 계좌" />
          </>
        )}
        <Field label="별명" note="선택" value={label} onChange={setLabel} placeholder={`예: ${brokerName(broker)} 주계좌`} />
        {/* 결과가 나와도 버튼이 밀리지 않게 빈 줄을 둔다 */}
        <p role="status" className="-mt-2 min-h-5 text-sm text-accent-mint">
          {isVerified && '연결을 확인했습니다. 저장하면 잔고를 가져옵니다.'}
        </p>
      </div>
    </Sheet>
  );
}

interface RenewKeysSheetProps {
  connectionId: string;
  broker: Broker;
  onClose: () => void;
  onSaved: () => void;
}

/** 만료됐거나 다시 발급받은 키로 바꾼다. 계좌번호는 처음 적은 것을 그대로 쓴다 */
export function RenewKeysSheet({ connectionId, broker, onClose, onSaved }: RenewKeysSheetProps) {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [isMissingShown, setIsMissingShown] = useState(false);
  const { isSaving, error, setError, save: runSave } = useSave(onClose);
  const words = broker === 'KIS'
    ? { id: '앱 키', idNote: 'App Key', secret: '앱 시크릿', secretNote: 'App Secret', credentials: { appKey: id, appSecret: secret } }
    : { id: '클라이언트 ID', idNote: 'client_id', secret: '클라이언트 시크릿', secretNote: 'client_secret', credentials: { clientId: id, clientSecret: secret } };

  const save = () => {
    if (isSaving) return;
    setIsMissingShown(true);
    if (!id || !secret) return;
    void runSave(async () => {
      // 서버가 증권사에 키를 확인하고 답한다
      await unwrap(await send(`/api/brokerage/connections/${connectionId}`, 'PUT', { credentials: words.credentials }, SYNC_LIMIT_MS));
      onSaved();
    }, '새 키로 바꾸지 못했습니다');
  };
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError('');
  };

  return (
    <Sheet
      title={`${brokerName(broker)} 새 키`}
      sub="계좌와 기록은 그대로 둡니다"
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      error={error}
      footer={
        <>
          <button type="button" className={SECONDARY_BTN} disabled={isSaving} onClick={onClose}>
            취소
          </button>
          <button type="submit" className={PRIMARY_BTN} disabled={isSaving}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label={words.id} note={words.idNote} value={id} onChange={edit(setId)} error={isMissingShown && !id ? `${words.id}를 입력해주세요` : undefined} />
        <Field label={words.secret} note={words.secretNote} value={secret} onChange={edit(setSecret)} error={isMissingShown && !secret ? `${words.secret}을 입력해주세요` : undefined} type="password" />
      </div>
    </Sheet>
  );
}

interface FieldProps {
  label: string;
  note?: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
}

function Field({ label, note, value, onChange, type = 'text', placeholder, error }: FieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
        {note && <span className="font-normal text-text-muted"> ({note})</span>}
      </label>
      <input
        id={id}
        className={INPUT}
        type={type}
        value={value}
        placeholder={placeholder}
        // 브라우저가 로그인 비밀번호를 채우지 않게
        autoComplete={type === 'password' ? 'new-password' : 'off'}
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
