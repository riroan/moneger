import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

/**
 * 이메일로 사용자 조회 (soft delete 제외)
 */
export async function findUserByEmail(email: string) {
  return prisma.user.findFirst({
    where: { email, deletedAt: null },
  });
}

/**
 * ID로 사용자 조회 (soft delete 제외)
 */
export async function findUserById(userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
  });
}

// 아무 비밀번호와도 맞지 않는 해시(hashPassword와 같은 강도)
const NO_MATCH_HASH = '$2b$10$emSdHZl./GbDZIOrxVUEneypPwAvuzuENqzjjL0RzBMuYmS83tEa6';

/**
 * 비밀번호 검증. 저장된 비밀번호가 없어도(없는 계정, Google로만 가입) 같은 시간을 들여 false —
 * 응답이 빠르면 가입하지 않은 이메일이라는 것이 드러난다.
 */
export async function verifyPassword(plainPassword: string, hashedPassword: string | null | undefined): Promise<boolean> {
  const matched = await bcrypt.compare(plainPassword, hashedPassword ?? NO_MATCH_HASH);
  return matched && !!hashedPassword;
}

/**
 * 비밀번호 해싱
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * 화면에 내려보내는 사용자 정보. 뺄 것이 아니라 보낼 것을 적는다 — 열이 늘어도 저절로 새어 나가지 않는다
 */
export function publicUser(user: { id: string; email: string; name: string | null }) {
  return { id: user.id, email: user.email, name: user.name };
}

/** 닉네임 바꾸기 */
export async function renameUser(userId: string, name: string) {
  return prisma.user.update({ where: { id: userId }, data: { name } });
}
