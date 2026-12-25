/** 마우스를 쓰는 기기는 자판이 늘 있다 — 칸에 초점을 줘도 화면 키보드가 올라와 가리지 않는다 */
export const hasKeyboard = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
