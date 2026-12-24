import type { IconType } from 'react-icons';
import { MdCelebration, MdFavorite, MdFlight, MdFolder, MdHome, MdSchool, MdShoppingBag, MdWork } from 'react-icons/md';

export const GROUP_ICONS = [
  { id: 'folder', icon: MdFolder, label: '기본' },
  { id: 'travel', icon: MdFlight, label: '여행' },
  { id: 'home', icon: MdHome, label: '집' },
  { id: 'celebration', icon: MdCelebration, label: '행사' },
  { id: 'work', icon: MdWork, label: '업무' },
  { id: 'school', icon: MdSchool, label: '학교' },
  { id: 'shopping', icon: MdShoppingBag, label: '쇼핑' },
  { id: 'health', icon: MdFavorite, label: '건강' },
];

/** 그룹의 아이콘. 모르는 값이면 폴더 */
export const getGroupIcon = (id: string | null | undefined): IconType => GROUP_ICONS.find((item) => item.id === id)?.icon ?? MdFolder;

export const COLOR_OPTIONS = [
  { name: '남색', value: '#6366F1' },
  { name: '파랑', value: '#3B82F6' },
  { name: '초록', value: '#10B981' },
  { name: '주황', value: '#F59E0B' },
  { name: '빨강', value: '#EF4444' },
  { name: '분홍', value: '#EC4899' },
  { name: '보라', value: '#8B5CF6' },
  { name: '하늘', value: '#06B6D4' },
];
