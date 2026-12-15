// 런타임 이미지의 마이그레이션 전용 설정 (initContainer: prisma migrate deploy --config).
// prisma.config.ts 는 'prisma/config' 를 import 하는데, standalone 이미지에는 CLI 를 전역으로 깔기 때문에
// 모듈 해석이 불안정하다. 이 파일은 import 가 없어 어디서든 로드된다.
// defineConfig() 가 자동으로 넣어 주던 engine: "classic" 을 직접 지정한다 (없으면 datasource 가 거부된다).
export default {
  engine: "classic",
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
};
