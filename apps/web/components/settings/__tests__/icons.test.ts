import { ICON_LIST, ICON_LABELS, getIconComponent, resolveIconId } from '../constants';

describe('카테고리 아이콘', () => {
  it('예전에 이모지로 저장된 기본 카테고리도 제 아이콘으로 — 전부 $로 보이던 문제', () => {
    expect(resolveIconId('🍽️')).toBe('restaurant'); // 변형 선택자(FE0F) 포함
    expect(resolveIconId('🛍️')).toBe('bag');
    expect(getIconComponent('🚗')).toBe(getIconComponent('car'));
    expect(getIconComponent('🚗')).not.toBe(getIconComponent(null));
  });

  it('모르는 값은 기본 아이콘', () => {
    expect(resolveIconId('🦄')).toBeNull();
    expect(getIconComponent('🦄')).toBe(getIconComponent('money'));
  });

  it('고를 수 있는 아이콘에는 모두 이름이 있다', () => {
    ICON_LIST.forEach((id) => expect(ICON_LABELS[id]).toBeTruthy());
  });
});
