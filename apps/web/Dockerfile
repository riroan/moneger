FROM node:24-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy root workspace files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
COPY packages/ ./packages/

RUN corepack enable pnpm && pnpm i --frozen-lockfile

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=deps /app/packages ./packages
COPY apps/web ./apps/web
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./

# Generate Prisma Client and create build-time .env
RUN rm -f /app/apps/web/.env && echo DATABASE_URL=mysql://root:mysql@mysql:3306/moneger > /app/apps/web/.env
WORKDIR /app/apps/web
RUN npx prisma generate
WORKDIR /app

# Build Next.js
RUN corepack enable pnpm && pnpm --filter web build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/apps/web/public ./apps/web/public

RUN mkdir .next
RUN chown nextjs:nodejs .next

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/prisma.migrate.config.mjs ./prisma.migrate.config.mjs

# 마이그레이션 initContainer(prisma-migrate)가 같은 이미지로 `prisma migrate deploy` 를 실행한다.
# standalone 출력에는 CLI 가 없어 전역 설치한다. 버전은 apps/web/package.json 의 prisma 와 맞춘다.
ARG PRISMA_VERSION=6.19.3
RUN npm install -g prisma@${PRISMA_VERSION}

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "apps/web/server.js"]
