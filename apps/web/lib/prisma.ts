import { PrismaClient } from '@prisma/client'
import { retryOnDeadlock } from './deadlock'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createClient() {
  const client = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
  })
  client.$transaction = retryOnDeadlock(client.$transaction.bind(client)) as PrismaClient['$transaction']
  return client
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
