'use client';

import { getGroupIcon } from '@/components/groups/constants';
import { useApi } from '@/lib/client/api';
import { createItem } from '@/lib/client/create-item';
import SearchSelect from './SearchSelect';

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
  const { data: groups = [], refetch } = useApi<GroupOption[]>(userId ? '/api/groups' : null);

  const create = async (name: string) => {
    const created = await createItem<GroupOption>('/api/groups', { name }, '그룹을 만들지 못했습니다');
    await refetch();
    return created.id;
  };

  return (
    <SearchSelect
      label={LABEL}
      noun="그룹"
      options={groups.map((group) => {
        const Icon = getGroupIcon(group.icon);
        return { id: group.id, name: group.name, icon: <Icon />, color: group.color || '#6366F1' };
      })}
      selectedId={selectedId}
      onSelect={onSelect}
      onClear={() => onSelect('')}
      onCreate={create}
    />
  );
}
