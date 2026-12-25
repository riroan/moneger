import type { Metadata } from 'next';
import { pageTitle } from '@/components/layout/nav';

/**
 * 브라우저 탭·방문 기록의 이름. 화면 머리글과 같은 이름표를 쓴다.
 * 이름이 모두 같으면 탭을 여럿 열었을 때 구분되지 않고, 화면을 옮겨도 화면 낭독기가 아무 말도 하지 않는다
 * (Next는 제목이 달라졌을 때만 읽어 준다).
 */
export const named = (title: string): Metadata => ({ title: `${title} - Moneger` });
export const pageMeta = (path: string): Metadata => named(pageTitle(path));
