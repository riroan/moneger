import { successResponse, errorResponse, isErrorResponse, isNonNegativeAmount, isShortText, isYearMonth, parseRequiredText } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { prisma } from '@/lib/prisma';
import { SAVINGS_GOAL } from '@/lib/constants';
import { createOnce, onceId } from '@/lib/services/create-once';
import { getActiveSavingsGoalsWithProgress } from '@/lib/services/savings.service';
import { goalAccountError } from './_account';

// GET /api/savings - 저축 목표 목록 조회
export const GET = authenticatedHandler('fetch savings goals', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const goalsWithProgress = await getActiveSavingsGoalsWithProgress(userId);
  return successResponse(goalsWithProgress);
});

// POST /api/savings - 저축 목표 생성
export const POST = authenticatedHandler('create savings goal', async (request, { userId }) => {
  const body = await request.json();
  const { icon, targetAmount, currentAmount, startYear, startMonth, targetYear, targetMonth, accountId } = body;

  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const name = parseRequiredText(body.name, '목표 이름을', 100);
  if (isErrorResponse(name)) return name;

  if (!icon || !targetAmount || !targetYear || !targetMonth) {
    return errorResponse('Missing required fields', 400);
  }
  if (!isShortText(icon)) return errorResponse('아이콘을 확인해주세요', 400);
  if (!isNonNegativeAmount(targetAmount) || Number(targetAmount) === 0 || (currentAmount && !isNonNegativeAmount(currentAmount))) {
    return errorResponse('금액을 확인해주세요', 400);
  }
  if (!isYearMonth(targetYear, targetMonth) || (startYear && !isYearMonth(startYear, startMonth))) {
    return errorResponse('목표 날짜를 확인해주세요', 400);
  }

  // 화면이 버튼을 감춰도 두 창에서 동시에 추가하면 넘을 수 있다
  const count = await prisma.savingsGoal.count({ where: { userId, deletedAt: null } });
  if (count >= SAVINGS_GOAL.MAX_COUNT) {
    return errorResponse(`저축 목표는 ${SAVINGS_GOAL.MAX_COUNT}개까지 만들 수 있습니다`, 400);
  }

  // 이 돈이 들어 있는 계좌. 연결하면 자산에서 계좌 잔액으로 한 번만 센다
  if (accountId) {
    const accountError = await goalAccountError(userId, accountId);
    if (accountError) return accountError;
  }

  const savingsGoal = await createOnce(
    onceId(request),
    (id) =>
      prisma.savingsGoal.create({
        data: {
          id,
          userId,
          name,
          icon,
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount) || 0,
          startYear: Number(startYear) || null,
          startMonth: Number(startMonth) || null,
          targetYear: Number(targetYear),
          targetMonth: Number(targetMonth),
          accountId: accountId || null,
        },
      }),
    (id) => prisma.savingsGoal.findFirst({ where: { id, userId, deletedAt: null } })
  );

  return successResponse(savingsGoal, 201);
});
