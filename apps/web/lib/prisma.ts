import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
    // 기본 형식은 넘긴 값(이메일·비밀번호 해시·금액)을 오류 글에 담아 운영 로그에 남긴다
    errorFormat: process.env.NODE_ENV === 'production' ? 'minimal' : 'colorless',
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
