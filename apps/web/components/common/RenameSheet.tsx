'use client';

import { useId, useState } from 'react';
import { INPUT, LABEL } from './field-class';
import FieldError from './FieldError';
import Sheet, { saveLabel } from './Sheet';
import { PRIMARY_BTN, SECONDARY_BTN } from './button-class';

interface RenameSheetProps {
  title: string;
  label: string;
  value: string;
  placeholder?: string;
  autoComplete?: string;
  /** 비워 두면 안 될 때의 안내. 없으면 비운 채로도 저장한다 */
  required?: string;
  hint?: string;
  /** 저장했으면 true — 시트를 닫는다. 실패 알림은 부르는 쪽이 띄운다 */
  onSave: (next: string) => Promise<boolean>;
  onClose: () => void;
}

/** 이름 하나만 바꾸는 시트(닉네임, 증권 계좌 별명) */
export default function RenameSheet({ title, label, value, placeholder, autoComplete, required, hint, onSave, onClose }: RenameSheetProps) {
  const id = useId();
  const [name, setName] = useState(value);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (!next && required) return setError(required);
    if (next === value) return onClose();
    setIsSaving(true);
    const saved = await onSave(next);
    setIsSaving(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="submit" disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input
        id={id}
        type="text"
        autoComplete={autoComplete ?? 'off'}
        enterKeyHint="done"
        maxLength={30}
        autoFocus
        value={name}
        placeholder={placeholder}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        aria-invalid={!!error}
        className={INPUT}
      />
      {error && <FieldError>{error}</FieldError>}
      {hint && <p className="mt-1.5 text-xs text-text-muted">{hint}</p>}
    </Sheet>
  );
}
