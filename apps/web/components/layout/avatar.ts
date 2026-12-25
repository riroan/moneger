/** 프로필 네모(데스크톱 메뉴 단추·폰 전체 메뉴). 글자색은 다른 그라디언트 단추와 같이 바탕색 — 밝은 화면에서 짙은 바탕에 짙은 글자였다 */
export const AVATAR =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-accent-purple to-accent-coral text-base font-bold text-bg-primary';

/** 닉네임의 첫 글자. 이모지로 시작하면 charAt은 반 토막을 돌려준다 */
export const avatarText = (name?: string | null, email?: string | null) => Array.from(name || email || '?')[0];
