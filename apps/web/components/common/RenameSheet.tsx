'use client';

import { useId, useState } from 'react';
import { INPUT, LABEL } from './field-class';
import FieldError from './FieldError';
import { useSave } from '@/hooks/useSave';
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
  /** 바꾸지 못했으면 던진다 */
  onSave: (next: string) => Promise<void>;
  /** 이유를 모를 때의 안내 */
  failure: string;
  onClose: () => void;
}

/** 이름 하나만 바꾸는 시트(닉네임, 증권 계좌 별명) */
export default function RenameSheet({ title, label, value, placeholder, autoComplete, required, hint, onSave, failure, onClose }: RenameSheetProps) {
  const id = useId();
  const [name, setName] = useState(value);
  const [nameError, setNameError] = useState('');
  const { isSaving, error, save: runSave } = useSave();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (!next && required) return setNameError(required);
    if (next === value) return onClose();
    await runSave(async () => {
      await onSave(next);
      onClose();
    }, failure);
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      onSubmit={save}
      error={error}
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
          setNameError('');
        }}
        aria-invalid={!!nameError}
        className={INPUT}
      />
      {nameError && <FieldError>{nameError}</FieldError>}
      {hint && <p className="mt-1.5 text-xs text-text-muted">{hint}</p>}
    </Sheet>
  );
}
