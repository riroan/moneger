# Moneger

Personal finance management application.

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.
The skill has specialized workflows that produce better results than ad-hoc answers.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review
- Save progress, checkpoint, resume → invoke checkpoint
- Code quality, health check → invoke health

## Design System

Always read DESIGN.md before making any visual or UI decisions.
All font choices, colors, spacing, and aesthetic direction are defined there.
Do not deviate without explicit user approval.
In QA mode, flag any code that doesn't match DESIGN.md.

## Health Stack

- typecheck: pnpm --filter web exec tsc --noEmit
- lint: pnpm --filter web lint
- test: pnpm --filter web test
- 게이트: `scripts/health.sh` (typecheck + web/shared 테스트 + `apps/web/scripts/check-design.sh`).
  Stop·SubagentStop 훅이 자동 실행한다 — 빨간 상태로는 턴도 서브에이전트도 끝나지 않는다.

## Team (에이전트 팀 운영)

메인 세션(fable)이 **팀장**이다: 기획, 디자인 감수, 개선안 도출·지시를 직접 하고,
필요시 새 디자인 시스템을 만든다. 실행 작업은 아래 팀원 에이전트에게 위임한다
(정의: `.claude/agents/`).

| 에이전트 | 모델 | 역할 | 투입 시점 |
|---|---|---|---|
| designer | opus | UI/UX 디자이너 | 디자인 작업 전반. 병렬로 여럿 고용 가능 |
| senior-designer | fable | 시니어 디자이너 | designer로 해결 안 될 때만 (에스컬레이션 전용) |
| design-assistant | sonnet | 리서치 어시스턴트 | 유사 서비스 분석·개선점 제안. 사용성 1순위 |
| developer | opus | 풀스택 개발자 | 기획·디자인 확정 후 구현 |
| qa-engineer | sonnet | QA 엔지니어 | 구현 완료 후 기능·UI/UX 검사 (보고만, 수정 안 함) |

기본 워크플로: 팀장 기획 → (필요시 design-assistant 조사) → designer 디자인 →
팀장 감수 → developer 구현 → qa-engineer 검사 → 팀장 최종 감수.

### 피드백 프로토콜 (성장 루프)

- 팀원의 작업이 끝나면 팀장이 산출물을 감수하고, 피드백 문서를
  `~/Documents/Obsidian Vault/Moneger 팀 피드백/<에이전트명>.md`에 날짜별로 추가 기록한다.
- 피드백 형식: `## YYYY-MM-DD <작업명>` 아래에 **잘한 점 / 개선할 점 / 다음 작업 적용 지침**.
- 각 에이전트는 작업 시작 시 자기 피드백 파일을 읽고 반영하도록 정의되어 있다.
  팀장은 감수 시 "반영한 과거 피드백" 항목이 보고에 있는지 확인한다.
