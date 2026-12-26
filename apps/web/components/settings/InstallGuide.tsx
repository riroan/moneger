'use client';

import { useState } from 'react';
import { MdAddBox, MdCheck, MdIosShare, MdMoreVert } from 'react-icons/md';
import { CARD_FRAME, SECONDARY_BTN, Sheet } from '@/components/common';
import SettingsRow from './SettingsRow';

const STEPS = {
  ios: [
    { icon: MdIosShare, text: "브라우저의 공유 버튼을 누릅니다. 안 보이면 ⋯ 안에 있습니다." },
    { icon: MdAddBox, text: "목록을 내려 '홈 화면에 추가'를 고릅니다" },
    { icon: MdCheck, text: "오른쪽 위 '추가'를 누릅니다" },
  ],
  android: [
    { icon: MdMoreVert, text: "브라우저 오른쪽 위 메뉴를 엽니다" },
    { icon: MdAddBox, text: "'홈 화면에 추가'나 '앱 설치'를 고릅니다" },
  ],
};

/** 폰 브라우저로 보고 있을 때만 어떤 폰인지. 이미 설치한 앱이나 PC면 null */
export function installablePhone(): keyof typeof STEPS | null {
  if (typeof window === 'undefined') return null;
  const isInstalled =
    (navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia?.('(display-mode: standalone)').matches;
  if (isInstalled) return null;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return 'ios';
  return /Android/.test(navigator.userAgent) ? 'android' : null;
}

/** 홈 화면에 추가하는 방법. iPhone은 사이트가 직접 설치를 띄울 수 없어 순서를 알려 준다 */
export default function InstallGuide() {
  const [phone] = useState(installablePhone);
  const [isOpen, setIsOpen] = useState(false);
  if (!phone) return null;

  return (
    <section className={`${CARD_FRAME} px-4 py-1 lg:px-5`}>
      <SettingsRow title="홈 화면에 추가" sub="앱처럼 전체 화면으로 열립니다" onClick={() => setIsOpen(true)} />
      {isOpen && (
        <Sheet
          title="홈 화면에 추가"
          onClose={() => setIsOpen(false)}
          footer={
            <button type="button" onClick={() => setIsOpen(false)} className={SECONDARY_BTN}>
              닫기
            </button>
          }
        >
          <ol className="flex flex-col gap-4">
            {STEPS[phone].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-base text-text-primary">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-bg-secondary text-xl text-accent-blue">
                  <Icon />
                </span>
                {text}
              </li>
            ))}
          </ol>
        </Sheet>
      )}
    </section>
  );
}
