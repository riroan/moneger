import {
  MdRestaurant,
  MdDirectionsCar,
  MdHome,
  MdWork,
  MdSportsEsports,
  MdMovie,
  MdShoppingCart,
  MdAttachMoney,
  MdCreditCard,
  MdLocalHospital,
  MdMenuBook,
  MdFlight,
  MdCardGiftcard,
  MdLocalCafe,
  MdFastfood,
  MdPerson,
  MdFavorite,
  MdShoppingBag,
  MdPayments,
  MdMusicNote,
  MdFitnessCenter,
  MdPets,
  MdStar,
  MdInventory,
  MdPhoneIphone,
  MdAccountBalance,
} from 'react-icons/md';
import { IconType } from 'react-icons';

// 아이콘 매핑 (아이콘 ID -> React Icon 컴포넌트)
export const ICON_MAP: Record<string, IconType> = {
  star: MdStar,
  box: MdInventory,
  restaurant: MdRestaurant,
  car: MdDirectionsCar,
  home: MdHome,
  work: MdWork,
  game: MdSportsEsports,
  movie: MdMovie,
  cart: MdShoppingCart,
  money: MdAttachMoney,
  card: MdCreditCard,
  hospital: MdLocalHospital,
  book: MdMenuBook,
  flight: MdFlight,
  gift: MdCardGiftcard,
  cafe: MdLocalCafe,
  food: MdFastfood,
  person: MdPerson,
  heart: MdFavorite,
  bag: MdShoppingBag,
  payment: MdPayments,
  music: MdMusicNote,
  fitness: MdFitnessCenter,
  pet: MdPets,
  phone: MdPhoneIphone,
  bank: MdAccountBalance,
};

// 아이콘 선택 버튼의 접근 가능한 이름(스크린리더). 아이콘만 있는 버튼이라 이름이 없으면 '버튼'으로만 읽힌다.
export const ICON_LABELS: Record<string, string> = {
  star: '별', box: '상자', restaurant: '식당', car: '자동차', home: '집', work: '일',
  game: '게임', movie: '영화', cart: '장바구니', money: '돈', card: '카드', hospital: '병원',
  book: '책', flight: '비행기', gift: '선물', cafe: '카페', food: '음식', person: '사람',
  heart: '하트', bag: '쇼핑백', payment: '결제', music: '음악', fitness: '운동', pet: '반려동물',
  phone: '휴대폰', bank: '은행',
};

// 아이콘 ID 목록 (DB에 저장되는 값)
export const ICON_LIST = Object.keys(ICON_MAP);

// 색상 목록 (6열 2행)
export const COLOR_LIST = [
  { name: '빨강', value: '#EF4444' },
  { name: '주황', value: '#F97316' },
  { name: '노랑', value: '#FBBF24' },
  { name: '라임', value: '#84CC16' },
  { name: '초록', value: '#10B981' },
  { name: '청록', value: '#14B8A6' },
  { name: '하늘', value: '#06B6D4' },
  { name: '파랑', value: '#3B82F6' },
  { name: '남색', value: '#6366F1' },
  { name: '보라', value: '#A855F7' },
  { name: '분홍', value: '#EC4899' },
  { name: '회색', value: '#6B7280' },
];

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** 목록에서 가장 비슷한 색. 기본 카테고리(식비·교통비 등)의 색은 목록에 없다 */
function nearestColor(hex: string) {
  const from = rgb(hex);
  const gap = (value: string) => rgb(value).reduce((sum, v, i) => sum + (v - from[i]) ** 2, 0);
  return COLOR_LIST.reduce((best, c) => (gap(c.value) < gap(best.value) ? c : best));
}

const isHex = (color: string | null | undefined): color is string => !!color && /^#[0-9a-f]{6}$/i.test(color);

/**
 * 수정 창의 색 목록. 지금 색이 목록에 없으면 표시되지 않고 다른 색을 눌러 보면 되돌아갈 수도 없었다.
 * 가장 비슷한 칸을 지금 색으로 바꿔 줄 수는 그대로 둔다.
 */
export function colorListWith(current: string | null | undefined): { name: string; value: string }[] {
  if (!isHex(current) || COLOR_LIST.some((c) => c.value === current.toUpperCase())) return COLOR_LIST;
  const nearest = nearestColor(current);
  return COLOR_LIST.map((c) => (c === nearest ? { name: '지금 색', value: current } : c));
}

/** 이름만 받고 만들 때의 아이콘·색: 이름과 맞는 아이콘, 가장 덜 쓴 색. 설정에서 바꿀 수 있다 */
export function lookFor(name: string, sameType: { color?: string | null }[]) {
  const used = sameType.map((c) => c.color).filter(isHex).map((color) => nearestColor(color).value);
  const uses = (color: string) => used.filter((value) => value === color).length;
  return {
    icon: ICON_LIST.find((id) => ICON_LABELS[id].length > 1 && name.includes(ICON_LABELS[id])) ?? 'star',
    color: COLOR_LIST.map((c) => c.value).reduce((best, c) => (uses(c) < uses(best) ? c : best)),
  };
}

// 가입할 때 만들어 주는 기본 카테고리는 한동안 이모지로 저장됐다. 화면은 아이콘 ID만 알아서
// 기본 카테고리가 전부 '$'로 보였다 — 이미 저장된 이모지도 맞는 아이콘으로 바꿔 읽는다.
const EMOJI_TO_ICON: Record<string, string> = {
  '🍽': 'restaurant', '🚗': 'car', '🛍': 'bag', '🎬': 'movie', '🏥': 'hospital', '🏠': 'home', '📱': 'phone',
  '💳': 'card', '🏦': 'bank', '💸': 'payment', '💰': 'money', '💵': 'payment', '🎁': 'gift', '💎': 'star',
};

/** 저장된 값(아이콘 ID 또는 예전 이모지)을 아이콘 ID로. 모르는 값이면 null */
export const resolveIconId = (icon: string | null | undefined): string | null => {
  if (!icon) return null;
  if (ICON_MAP[icon]) return icon;
  return EMOJI_TO_ICON[icon.replace(/\uFE0F/g, '')] ?? null;
};

// 아이콘 ID로 React Icon 컴포넌트 가져오기
export const getIconComponent = (icon: string | null | undefined): IconType => {
  const id = resolveIconId(icon);
  return id ? ICON_MAP[id] : MdAttachMoney; // 기본 아이콘
};
