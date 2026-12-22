'use client';

import { useState } from 'react';
import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';
import Sheet, { INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN } from '@/components/accounts/Sheet';
import ColorSwatches from '@/components/common/ColorSwatches';
import { COLOR_OPTIONS } from './constants';

const ICON_OPTIONS = [
  { key: 'folder', icon: MdFolder, label: '기본' },
  { key: 'travel', icon: MdFlight, label: '여행' },
  { key: 'home', icon: MdHome, label: '집' },
  { key: 'celebration', icon: MdCelebration, label: '행사' },
  { key: 'work', icon: MdWork, label: '업무' },
  { key: 'school', icon: MdSchool, label: '학교' },
  { key: 'shopping', icon: MdShoppingBag, label: '쇼핑' },
  { key: 'health', icon: MdFavorite, label: '건강' },
];

export interface GroupFormData {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
}

interface GroupFormSheetProps {
  /** 있으면 수정, 없으면 새로 만들기 */
  group?: { name: string; description: string | null; icon: string | null; color: string | null };
  onClose: () => void;
  /** 저장했으면 true. false면 입력을 남겨 둔다 */
  onSave: (data: GroupFormData) => Promise<boolean>;
}

export default function GroupFormSheet({ group, onClose, onSave }: GroupFormSheetProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [icon, setIcon] = useState(group?.icon || 'folder');
  const [color, setColor] = useState(group?.color || COLOR_OPTIONS[0].value);

  const handleSubmit = async () => {
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    const saved = await onSave({
      name: name.trim(),
      description: description.trim(), // 빈 글자도 보낸다 — 빼고 보내면 지운 설명이 그대로 남는다
      icon,
      color,
    });
    setIsSaving(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      title={group ? '그룹 수정' : '새 그룹 만들기'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={handleSubmit} disabled={!name.trim() || isSaving} className={PRIMARY_BTN}>
            {isSaving ? '저장 중...' : group ? '저장' : '만들기'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <label htmlFor="group-form-name" className={LABEL}>그룹 이름</label>
          <input
            id="group-form-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 제주도 여행"
            className={INPUT}
            maxLength={30}
          />
        </div>

        <div>
          <label htmlFor="group-form-description" className={LABEL}>
            설명 <span className="font-normal text-text-muted">(선택)</span>
          </label>
          <input
            id="group-form-description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="예: 2026년 4월 3박4일"
            className={INPUT}
            maxLength={50}
          />
        </div>

        <div>
          <p id="group-form-icon" className={LABEL}>아이콘</p>
          <div role="group" aria-labelledby="group-form-icon" className="grid grid-cols-4 gap-2.5">
            {ICON_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setIcon(option.key)}
                aria-label={option.label}
                aria-pressed={icon === option.key}
                className={`flex h-11 items-center justify-center rounded-[10px] transition-colors cursor-pointer ${
                  icon === option.key ? 'bg-accent-blue/20 ring-2 ring-accent-blue' : 'bg-bg-secondary hover:bg-bg-card-hover'
                }`}
              >
                <option.icon className="text-xl" style={{ color }} />
              </button>
            ))}
          </div>
        </div>

        <div>
          <p id="group-form-color" className={LABEL}>색상</p>
          <ColorSwatches columns={4} labelledBy="group-form-color" options={COLOR_OPTIONS} value={color} onChange={setColor} />
        </div>
      </div>
    </Sheet>
  );
}
