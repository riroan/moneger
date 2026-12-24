import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** 아이폰 홈 화면 아이콘 — 앱 안의 로고와 같은 그림. 모서리는 아이폰이 깎으므로 네모를 꽉 채운다 */
export default async function AppleIcon() {
  const logo = await readFile(join(process.cwd(), 'public/logo.svg'), 'utf8');
  const square = `data:image/svg+xml;base64,${Buffer.from(logo.replace('rx="112"', '')).toString('base64')}`;

  return new ImageResponse(
    <img src={square} width={size.width} height={size.height} alt="" />,
    size,
  );
}
