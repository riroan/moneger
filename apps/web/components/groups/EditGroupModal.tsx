'use client';

import { useState } from 'react';
import { FaTimes } from 'react-icons/fa';
import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';
import { useEscapeKey, useBottomSheet } from '@/hooks';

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

const COLOR_OPTIONS = [
  '#6366F1', '#3B82F6', '#10B981', '#F59E0B',
  '#EF4444', '#EC4899', '#8B5CF6', '#06B6D4',
];

interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
}

interface EditGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEdit: (data: { id: string; name: string; description?: string; icon?: string; color?: string }) => Promise<boolean>;
  group: GroupSummary;
}

export default function EditGroupModal({ isOpen, onClose, onEdit, group }: EditGroupModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description || '');
  const [selectedIcon, setSelectedIcon] = useState(group.icon || 'folder');
  const [selectedColor, setSelectedColor] = useState(group.color || '#6366F1');

  useEscapeKey(isOpen, onClose);

  const sheetRef = useBottomSheet(onClose, { open: isOpen });

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    const saved = await onEdit({
      id: group.id,
      name: name.trim(),
      description: description.trim() || undefined,
      icon: selectedIcon,
      color: selectedColor,
    });
    setIsSaving(false);
    if (saved) onClose(); // 실패하면 입력을 남겨 둔다
  };



  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" className="relative bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out]">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-text-primary">그룹 수정</h2>
          <button aria-label="닫기" onClick={onClose} className="tap-target text-text-muted hover:text-text-secondary cursor-pointer">
            <FaTimes />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {/* 이름 */}
          <div>
            <label htmlFor="edit-group-modal-1" className="text-xs text-text-secondary mb-1.5 block">그룹 이름 *</label>
            <input id="edit-group-modal-1"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-bg-secondary border border-[var(--border)] rounded-xl px-4 py-3 text-base text-text-primary focus:outline-none focus:border-accent-blue"
              maxLength={30}
            />
          </div>

          {/* 설명 */}
          <div>
            <label htmlFor="edit-group-modal-2" className="text-xs text-text-secondary mb-1.5 block">설명 (선택)</label>
            <input id="edit-group-modal-2"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-bg-secondary border border-[var(--border)] rounded-xl px-4 py-3 text-base text-text-primary focus:outline-none focus:border-accent-blue"
              maxLength={50}
            />
          </div>

          {/* 아이콘 */}
          <div>
            <p id="edit-group-modal-group-1" className="text-xs text-text-secondary mb-1.5 block">아이콘</p>
            <div role="group" aria-labelledby="edit-group-modal-group-1" className="flex flex-wrap gap-2 justify-center">
              {ICON_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.key}
                    onClick={() => setSelectedIcon(opt.key)}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-all ${
                      selectedIcon === opt.key
                        ? 'bg-accent-blue/20 ring-2 ring-accent-blue'
                        : 'bg-bg-secondary hover:bg-bg-card-hover'
                    }`}
                    title={opt.label}
                  >
                    <Icon className="text-lg" style={{ color: selectedColor }} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 색상 */}
          <div>
            <p id="edit-group-modal-group-2" className="text-xs text-text-secondary mb-1.5 block">색상</p>
            <div role="group" aria-labelledby="edit-group-modal-group-2" className="flex flex-wrap gap-2 justify-center">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  onClick={() => setSelectedColor(color)}
                  className={`w-10 h-10 rounded-full cursor-pointer transition-all ${
                    selectedColor === color ? 'ring-2 ring-offset-2 ring-offset-bg-card' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-bg-secondary text-text-secondary text-sm font-medium cursor-pointer hover:bg-bg-card-hover transition-colors"
          >
            취소
          </button>
          <button
            onClick={handleSubmit}
            disabled={!name.trim() || isSaving}
            className="flex-1 py-3 rounded-xl bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
