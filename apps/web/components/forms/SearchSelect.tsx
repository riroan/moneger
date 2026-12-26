'use client';

import { FieldError } from '@/components/common';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { MdAdd, MdClose, MdKeyboardArrowDown } from 'react-icons/md';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { errorText } from '@/lib/client/error-text';
import { hasKeyboard } from '@/lib/client/has-keyboard';
import { matchesTyping } from '@/lib/utils/hangul';

export interface SelectOption {
  id: string;
  name: string;
  icon: ReactNode;
  color: string;
}

interface SearchSelectProps {
  label: ReactNode;
  /** 화면 읽기 프로그램이 부르는 이름이자 안내 문구의 주어. 예: '카테고리' */
  noun: string;
  options: SelectOption[];
  selectedId: string;
  /** 목록에는 없지만 이미 골라져 있는 값(지운 카테고리 등)도 이름을 보여 준다 */
  missingSelected?: SelectOption;
  onSelect: (id: string) => void;
  /** 고른 것을 비울 수 있는 칸이면 */
  onClear?: () => void;
  /** 찾는 이름이 없을 때 그 이름으로 만들고 id를 돌려준다. 못 만들면 이유를 담아 던진다 */
  onCreate?: (name: string) => Promise<string>;
  error?: string;
  /** 목록을 아직 모를 때 목록 자리에 띄우는 한 줄. onRetry가 있으면 눌러서 다시 받는다 */
  pending?: { text: string; onRetry?: () => void };
  /** 칸 바로 아래, 펼친 목록에 덮이는 자리(자주 쓰는 것 등) */
  children?: ReactNode;
}

const NEW_NAME_MAX = 20;


/**
 * 검색되는 선택 칸(카테고리·그룹).
 *
 * 처음 누르면 목록만 연다 — 글자 칸이라 누를 때마다 키보드가 올라와 목록을 가렸다. 한 번 더 누르면 키보드가 나와 검색한다.
 * 키보드가 있는 기기에서는 바로 쳐서 찾고 ↑↓·Enter로 고른다.
 */
export default function SearchSelect({
  label,
  noun,
  options,
  selectedId,
  missingSelected,
  onSelect,
  onClear,
  onCreate,
  error: fieldError,
  pending,
  children,
}: SearchSelectProps) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(-1);
  const [isCreating, setIsCreating] = useState(false);
  const [isNaming, setIsNaming] = useState(false);
  const [createError, setCreateError] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const isReturning = useRef(false);
  const error = createError || fieldError;

  const selected = options.find((o) => o.id === selectedId) ?? (missingSelected?.id === selectedId ? missingSelected : undefined);
  const shown = useMemo(() => {
    const q = search.trim();
    return q ? options.filter((o) => matchesTyping(o.name, q)) : options;
  }, [options, search]);

  // 목록 끝 줄: 아직 안 쳤으면 이름을 묻고, 똑같은 이름이 없으면 그 이름으로 만든다. 한글을 치는 중간('ㅅ')에는 내지 않는다
  const newName = search.trim();
  const canCreate =
    !!onCreate &&
    !pending &&
    newName.length <= NEW_NAME_MAX &&
    !/[ㄱ-ㅎㅏ-ㅣ]/.test(newName) &&
    !options.some((o) => o.name.toLowerCase() === newName.toLowerCase());
  const rowCount = shown.length + (canCreate ? 1 : 0);

  // 키보드는 초점을 받을 때의 inputMode로 정해진다 — 바꾼 뒤 다시 초점을 준다
  const startTyping = () => {
    flushSync(() => setIsTyping(true));
    inputRef.current?.blur();
    inputRef.current?.focus();
  };

  const open = () => {
    if (isOpen) return;
    setSearch('');
    setCreateError('');
    setActive(-1);
    setIsOpen(true);
  };
  const close = () => {
    setIsOpen(false);
    setIsTyping(false);
    setIsNaming(false);
    setSearch('');
    setActive(-1);
  };
  /** 폰은 키보드를 내린다. 자판이 있는 기기는 초점을 두어 Tab이 다음 칸으로 이어지고, 이어서 치면 이름을 갈아 끼운다 */
  const leaveInput = () => {
    if (!hasKeyboard()) return inputRef.current?.blur();
    isReturning.current = true;
    inputRef.current?.focus();
    isReturning.current = false;
    requestAnimationFrame(() => document.activeElement === inputRef.current && inputRef.current?.select());
  };
  const choose = (optionId: string) => {
    setCreateError('');
    onSelect(optionId);
    close();
    leaveInput();
  };

  const create = async () => {
    if (!onCreate || isCreating) return;
    if (!newName) {
      setIsNaming(true);
      startTyping();
      return;
    }
    setIsCreating(true);
    try {
      choose(await onCreate(newName));
    } catch (e) {
      setCreateError(errorText(e, `${noun}${noun === '카테고리' ? '를' : '을'} 만들지 못했습니다`));
      close();
      inputRef.current?.blur();
    } finally {
      setIsCreating(false);
    }
  };

  // 목록만 닫는다 — 시트까지 닫혀 입력이 사라지지 않게
  useEscapeKey(isOpen, () => {
    close();
    // 키보드로 이어서 치면 고른 이름을 갈아 끼우게 — 이름 뒤에 붙어 '식비교'로 검색되던 것
    if (hasKeyboard()) requestAnimationFrame(() => document.activeElement === inputRef.current && inputRef.current?.select());
  });

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [isOpen]);

  // 열리면 목록이, 검색할 때는 입력 칸이 보이게 시트를 스크롤한다
  useEffect(() => {
    if (!isOpen) return;
    if (isTyping) boxRef.current?.scrollIntoView({ block: 'start' });
    else listRef.current?.scrollIntoView({ block: 'nearest' });
    // 고를 것을 받기 전에 열면 목록이 뒤늦게 길어져 시트 아래로 넘친다
  }, [isOpen, isTyping, options.length]);

  useEffect(() => {
    if (active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) return open();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (rowCount === 0 ? -1 : (Math.max(i, step > 0 ? -1 : 0) + step + rowCount) % rowCount));
    } else if (e.key === 'Enter' && isOpen) {
      // 폼이 저장돼 버리지 않게 막고, 짚은 것(없으면 검색 결과 맨 위)을 고른다
      e.preventDefault();
      if (canCreate && active === shown.length) return void create();
      const target = shown[active] ?? (search.trim() ? shown[0] : undefined);
      if (target) choose(target.id);
    } else if (e.key === 'Tab') {
      close();
    }
  };

  return (
    <div ref={boxRef} className="scroll-mt-4">
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-text-secondary">
        {label}
      </label>
      <div className="relative">
        <div
          className={`flex w-full items-center rounded-[12px] border bg-bg-secondary pl-4 text-text-primary transition-colors ${
            error ? 'border-accent-coral focus-within:border-accent-coral' : 'border-[var(--border)] focus-within:border-accent-blue'
          }`}
        >
          {selected && !isOpen && (
            <span aria-hidden className="mr-2" style={{ color: selected.color }}>
              {selected.icon}
            </span>
          )}
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            autoComplete="off"
            enterKeyHint="done"
            inputMode={isTyping ? 'text' : 'none'}
            placeholder={
              !isOpen ? `${noun} 선택` : isNaming ? `새 ${noun} 이름` : isTyping || hasKeyboard() ? `${noun} 검색` : '한 번 더 누르면 검색'
            }
            value={isOpen ? search : selected?.name ?? ''}
            onChange={(e) => {
              setSearch(e.target.value);
              setActive(-1);
              setIsOpen(true);
            }}
            onPointerDown={() => {
              wasOpen.current = isOpen;
            }}
            onClick={() => {
              if (!isOpen) return open();
              if (wasOpen.current && !isTyping) startTyping();
            }}
            onFocus={() => {
              if (!isReturning.current) open();
            }}
            onKeyDown={onKeyDown}
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-text-primary outline-none placeholder:text-text-muted"
          />
          {selected && onClear && !isOpen && (
            <button
              type="button"
              aria-label={`${noun} 선택 해제`}
              onClick={onClear}
              className="-mr-2 flex h-12 w-11 shrink-0 cursor-pointer items-center justify-center text-text-muted transition-colors hover:text-text-secondary"
            >
              <MdClose className="text-base" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${noun} 목록 ${isOpen ? '닫기' : '열기'}`}
            aria-expanded={isOpen}
            onClick={() => (isOpen ? close() : open())}
            className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center text-text-secondary transition-colors hover:text-text-primary"
          >
            <MdKeyboardArrowDown className={`text-xl transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {isOpen && (
          <div
            ref={listRef}
            id={`${id}-list`}
            role={pending ? undefined : 'listbox'}
            aria-label={pending ? undefined : `${noun} 목록`}
            className={`absolute left-0 right-0 top-full z-20 mt-2 scroll-mb-2 overflow-y-auto overflow-x-hidden overscroll-contain rounded-[12px] border border-[var(--border)] bg-bg-card shadow-2xl ${
              isTyping ? 'max-h-44' : 'max-h-[min(15rem,50dvh)]'
            }`}
          >
            {shown.map((option, i) => (
              <button
                key={option.id}
                id={`${id}-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={option.id === selectedId}
                onClick={() => choose(option.id)}
                className={`flex min-h-12 w-full cursor-pointer items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left text-base text-text-primary transition-colors last:border-b-0 hover:bg-bg-card-hover ${
                  i === active || option.id === selectedId ? 'bg-bg-card-hover' : ''
                }`}
              >
                <span aria-hidden className="shrink-0" style={{ color: option.color }}>
                  {option.icon}
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{option.name}</span>
              </button>
            ))}
            {canCreate && (
              <button
                id={`${id}-${shown.length}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={false}
                disabled={isCreating}
                onClick={create}
                className={`flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-base text-accent-blue transition-colors hover:bg-bg-card-hover disabled:opacity-50 ${
                  active === shown.length ? 'bg-bg-card-hover' : ''
                }`}
              >
                <MdAdd aria-hidden className="shrink-0" />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {isCreating ? '만드는 중…' : newName ? `'${newName}' ${noun} 만들기` : `새 ${noun} 만들기`}
                </span>
              </button>
            )}
            {pending?.onRetry && (
              <button
                type="button"
                tabIndex={-1}
                onClick={pending.onRetry}
                className="flex min-h-12 w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 px-4 py-3 text-left text-sm text-text-muted transition-colors hover:bg-bg-card-hover"
              >
                {pending.text}
                <span className="font-medium text-accent-blue">다시 시도</span>
              </button>
            )}
            {pending && !pending.onRetry && <p className="px-4 py-3 text-center text-sm text-text-muted">{pending.text}</p>}
            {rowCount === 0 && !pending && (
              <p className="px-4 py-3 text-center text-sm text-text-muted">일치하는 {noun === '카테고리' ? '카테고리가' : `${noun}이`} 없습니다</p>
            )}
          </div>
        )}
      </div>
      {children}
      {error && (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      )}
    </div>
  );
}
