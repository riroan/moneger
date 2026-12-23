import { logger } from '../logger';

const prismaError = () =>
  Object.assign(
    new Error(`
Invalid \`prisma.user.create()\` invocation:

{
  data: {
    email: "secret@example.com",
    password: "$2b$10$hash"
  }
}

Argument \`name\`: Invalid value provided. Expected String or Null, provided Object.`),
    { name: 'PrismaClientValidationError' }
  );

describe('logger', () => {
  const env = process.env as Record<string, string | undefined>;
  const before = env.NODE_ENV;
  let output: jest.SpyInstance;

  beforeEach(() => {
    output = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    env.NODE_ENV = before;
    output.mockRestore();
  });

  it('운영에서는 Prisma 오류에 담긴 입력값을 남기지 않고, 어디서 왜 실패했는지는 남긴다', () => {
    env.NODE_ENV = 'production';
    logger.error('Failed to signup', prismaError());

    const text = String(output.mock.calls[0][0]);
    expect(text).not.toMatch(/secret@example\.com|\$2b\$/);
    expect(text).toContain('prisma.user.create()');
    expect(text).toContain('Argument `name`: Invalid value provided');
  });

  it('다른 오류는 그대로 남긴다', () => {
    env.NODE_ENV = 'production';
    logger.error('Failed', new Error('request failed'));
    expect(String(output.mock.calls[0][0])).toContain('request failed');
  });
});
