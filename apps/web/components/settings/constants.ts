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
};

// 아이콘 선택 버튼의 접근 가능한 이름(스크린리더). 아이콘만 있는 버튼이라 이름이 없으면 '버튼'으로만 읽힌다.
export const ICON_LABELS: Record<string, string> = {
  star: '별', box: '상자', restaurant: '식당', car: '자동차', home: '집', work: '일',
  game: '게임', movie: '영화', cart: '장바구니', money: '돈', card: '카드', hospital: '병원',
  book: '책', flight: '비행기', gift: '선물', cafe: '카페', food: '음식', person: '사람',
  heart: '하트', bag: '쇼핑백', payment: '결제', music: '음악', fitness: '운동', pet: '반려동물',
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

// 아이콘 ID로 React Icon 컴포넌트 가져오기
export const getIconComponent = (iconId: string | null | undefined): IconType => {
  if (!iconId || !ICON_MAP[iconId]) {
    return MdAttachMoney; // 기본 아이콘
  }
  return ICON_MAP[iconId];
};
