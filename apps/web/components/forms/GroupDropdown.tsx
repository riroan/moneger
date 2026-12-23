'use client';

import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';
import { useApi } from '@/lib/client/api';
import SearchSelect from './SearchSelect';

const GROUP_ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  folder: MdFolder,
  travel: MdFlight,
  home: MdHome,
  celebration: MdCelebration,
  work: MdWork,
  school: MdSchool,
  shopping: MdShoppingBag,
  health: MdFavorite,
};

interface GroupOption {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
}

interface GroupDropdownProps {
  userId: string;
  selectedId: string;
  onSelect: (id: string) => void;
}

const LABEL = (
  <>
    그룹 <span className="text-text-muted font-normal">(선택)</span>
  </>
);

export default function GroupDropdown({ userId, selectedId, onSelect }: GroupDropdownProps) {
  const { data: groups = [], isLoading } = useApi<GroupOption[]>(userId ? '/api/groups' : null);

  if (groups.length === 0) {
    return (
      <div>
        <p className="block text-sm text-text-secondary font-medium mb-2">{LABEL}</p>
        <div className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] py-3.5 px-4">
          <span className="text-sm text-text-muted">
            {isLoading ? '불러오는 중...' : <>메뉴의 &lsquo;그룹&rsquo;에서 먼저 만들어주세요</>}
          </span>
        </div>
      </div>
    );
  }

  return (
    <SearchSelect
      label={LABEL}
      noun="그룹"
      options={groups.map((group) => {
        const Icon = GROUP_ICON_MAP[group.icon || 'folder'] || MdFolder;
        return { id: group.id, name: group.name, icon: <Icon />, color: group.color || '#6366F1' };
      })}
      selectedId={selectedId}
      onSelect={onSelect}
      onClear={() => onSelect('')}
    />
  );
}
