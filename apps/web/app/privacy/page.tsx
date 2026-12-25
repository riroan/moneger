import LegalPage, { LegalSection } from '@/components/legal/LegalPage';
import { named } from '@/lib/page-meta';

export const metadata = named('개인정보 처리방침');

export default function PrivacyPage() {
  return (
    <LegalPage
      title="개인정보 처리방침"
      effectiveDate="2026년 1월 26일"
      intro={
        <p>
        MONEGER(이하 &quot;서비스&quot;)는 이용자의 개인정보를 중요시하며, 「개인정보 보호법」을 준수합니다.
        본 개인정보 처리방침을 통해 이용자의 개인정보가 어떻게 수집·이용되고 보호되는지 안내드립니다.
      </p>
      }
    >
      {/* Section 1 */}
      <LegalSection num={1} title="수집하는 개인정보">
        <h3 className="text-base font-semibold text-text-primary mt-5 mb-3">수집 항목</h3>
        <div className="overflow-x-auto my-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  수집 시점
                </th>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  수집 항목
                </th>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  수집 목적
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">회원가입</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  이메일, 비밀번호 (단방향 암호화), 닉네임
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">회원 식별 및 서비스 제공</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">Google 로그인</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  이메일, 이름, Google 계정 고유 번호
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">회원 식별 및 로그인</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">서비스 이용</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  수입·지출 내역, 카테고리, 예산, 고정비, 거래 그룹, 저축 목표, 계좌(이름·금융기관·잔액·이체), 대출, 기타 자산, 위시리스트
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">서비스 제공</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">증권사 연결 (선택)</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  증권사 API 인증 정보 (암호화 저장), 계좌번호, 잔고, 보유 종목
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">증권 자산 조회</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">자동 수집</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  기기정보, 접속 로그, IP 주소
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">서비스 개선 및 오류 분석</td>
              </tr>
            </tbody>
          </table>
        </div>
      </LegalSection>

      {/* Section 2 */}
      <LegalSection num={2} title="개인정보 보유 기간">
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li><strong className="text-text-primary">회원 정보:</strong> 회원 탈퇴 시까지</li>
          <li><strong className="text-text-primary">서비스 이용 기록:</strong> 회원 탈퇴 시 즉시 삭제</li>
          <li><strong className="text-text-primary">접속 로그:</strong> 3개월 (통신비밀보호법)</li>
        </ul>
        <p className="text-sm mb-3">
          회원 탈퇴 시 개인정보는 즉시 파기됩니다. 단, 관련 법령에 따라 보존이 필요한 경우 해당 기간 동안 보관 후 파기합니다.
        </p>
      </LegalSection>

      {/* Section 3 */}
      <LegalSection num={3} title="개인정보 제3자 제공">
        <p className="text-sm mb-3">
          서비스는 원칙적으로 이용자의 개인정보를 제3자에게 제공하지 않습니다.
        </p>
        <p className="text-sm mb-3">다만, 아래의 경우는 예외로 합니다:</p>
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li>이용자가 사전에 동의한 경우</li>
          <li>법령에 따라 수사기관의 요청이 있는 경우</li>
        </ul>
        <p className="text-sm mb-3">
          AI 기능을 위해 외부 업체에 보내는 정보는 아래 4항에서 안내합니다.
        </p>
      </LegalSection>

      {/* Section 4 — 보내는 항목은 lib/services/ai-summary.ts의 buildMessages와 같아야 한다 */}
      <LegalSection num={4} title="AI 기능의 외부 처리 및 국외 이전">
        <p className="text-sm mb-3">
          서비스는 자산 화면의 &quot;AI 한 줄 평&quot;을 만들기 위해 아래와 같이 자산 요약 지표를 국외 업체에 전송합니다.
        </p>
        <div className="my-4">
          <table className="w-full border-collapse text-sm">
            <tbody>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  이전받는 자
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  OpenAI OpCo, LLC (privacy@openai.com)
                </td>
              </tr>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  이전 국가
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  미국
                </td>
              </tr>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  이전 항목
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  대상 월의 자산 요약 지표: 총자산, 현금·투자·저축·기타 비율, 월 수입·소비·저축 합계와 현금흐름, 소비 예산과 사용률, 저축률, 비상금 여력, 투자 평가손익, 그리고 이 값들의 전월 대비 변화
                </td>
              </tr>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  이전 시기·방법
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  이용자가 자산 화면에서 AI 한 줄 평의 “생성” 또는 “다시 생성”을 누를 때마다 암호화 통신으로 전송
                </td>
              </tr>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  이용 목적
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  AI 한 줄 평 문장 생성
                </td>
              </tr>
              <tr>
                <th scope="row" className="w-24 p-3 text-left align-top border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary [word-break:keep-all] sm:w-36">
                  보유 기간
                </th>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all] [overflow-wrap:anywhere]">
                  OpenAI 정책에 따라 최대 30일 보관 후 삭제 (법령상 의무나 서비스 보호를 위해 필요한 경우 더 길 수 있음)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li>
            <strong className="text-text-primary">보내지 않는 정보:</strong> 이메일, 닉네임, 개별 거래 내역, 계좌 정보, 보유 종목명, 저축 목표명은 전송하지 않습니다.
          </li>
          <li>
            <strong className="text-text-primary">학습 이용:</strong> OpenAI는 API로 받은 데이터를 기본적으로 모델 학습에 사용하지 않는다고 밝히고 있습니다.
          </li>
          <li>
            <strong className="text-text-primary">거부 방법:</strong> AI 한 줄 평을 생성하지 않으면 전송되지 않습니다. 이 경우 AI 한 줄 평만 볼 수 없고, 다른 기능은 그대로 이용할 수 있습니다.
          </li>
        </ul>
      </LegalSection>

      {/* Section 5 */}
      <LegalSection num={5} title="이용자의 권리">
        <p className="text-sm mb-3">이용자는 언제든지 다음의 권리를 행사할 수 있습니다:</p>
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li><strong className="text-text-primary">열람:</strong> 본인의 개인정보 열람 요청</li>
          <li><strong className="text-text-primary">정정:</strong> 잘못된 정보의 정정 요청</li>
          <li><strong className="text-text-primary">삭제:</strong> 개인정보 삭제 요청</li>
          <li><strong className="text-text-primary">탈퇴:</strong> 앱 내 설정에서 회원 탈퇴</li>
        </ul>
        <p className="text-sm mb-3">
          이용자는 개인정보보호법 등 관계 법령에 따라 개인정보에 대한 권리를 행사할 수 있습니다.
        </p>
      </LegalSection>

      {/* Section 6 */}
      <LegalSection num={6} title="개인정보 보호 조치">
        <p className="text-sm mb-3">
          서비스는 이용자의 개인정보를 안전하게 보호하기 위해 다음과 같은 기술적·관리적 조치를 취하고 있습니다.
        </p>
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li>비밀번호는 단방향 암호화되어 저장됩니다.</li>
          <li>개인정보 전송 시 SSL/TLS 암호화 통신을 적용합니다.</li>
          <li>개인정보에 대한 접근 권한을 최소한의 인원으로 제한합니다.</li>
        </ul>
        <div className="p-4 rounded-[12px] border border-accent-yellow/40 bg-bg-card my-4 text-sm text-text-primary">
          단, 이용자의 부주의로 인한 개인정보 유출에 대해서는 서비스가 책임을 지지 않습니다.
        </div>
      </LegalSection>

      {/* Section 7 */}
      <LegalSection num={7} title="쿠키와 로컬 스토리지">
        <p className="text-sm mb-3">
          서비스는 로그인 유지와 화면 설정 저장을 위해 브라우저의 쿠키와 로컬 스토리지를 사용합니다. 광고나 이용 행태 추적에는 사용하지 않습니다.
        </p>
        <div className="overflow-x-auto my-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  저장 항목
                </th>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  용도
                </th>
                <th className="p-3 text-left border border-[var(--border)] bg-bg-secondary font-semibold text-text-primary">
                  삭제 시점
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">쿠키: 로그인</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  로그인 상태 유지
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로그아웃·탈퇴 시 또는 30일 후</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">쿠키: Google 로그인 확인</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  로그인 요청 위조 방지
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로그인 직후 (최대 10분)</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로컬 스토리지: 로그인 표시 (회원 번호, 이름, 요금제)</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  다시 열 때 화면을 바로 표시
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로그아웃·탈퇴 시</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로컬 스토리지: 화면 기록 (홈 배치, 닫은 알림, AI 안내 확인)</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  이용 편의
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">탈퇴 시 또는 브라우저 데이터 삭제 시</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로컬 스토리지: 적다 만 내역 (금액, 내용, 카테고리, 그룹, 날짜)</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  적는 도중 앱이 꺼졌을 때 이어 적기
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">앱으로 돌아왔을 때 또는 다음에 열 때</td>
              </tr>
              <tr>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">로컬 스토리지: 테마</td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">
                  다크/라이트 모드 설정
                </td>
                <td className="p-3 border border-[var(--border)] bg-bg-card [word-break:keep-all]">브라우저 데이터 삭제 시</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="list-disc pl-5 my-3 space-y-2 text-sm">
          <li>
            <strong className="text-text-primary">거부 방법:</strong> 브라우저 설정에서 쿠키와 사이트 데이터를 삭제하거나 차단할 수 있습니다.
          </li>
          <li>쿠키를 차단하면 로그인할 수 없고, 로컬 스토리지를 차단하면 화면 설정이 저장되지 않습니다.</li>
        </ul>
      </LegalSection>

      {/* Section 8 */}
      <LegalSection num={8} title="처리방침 변경">
        <p className="text-sm mb-3">
          개인정보 처리방침이 변경되는 경우 시행 7일 전부터 화면 내 알림을 통해 안내드립니다.
        </p>
      </LegalSection>

      {/* Section 9 */}
      <LegalSection num={9} title="문의">
        <div className="p-5 rounded-[12px] border border-[var(--border)] bg-bg-card my-4">
          <h3 className="text-sm font-semibold text-text-primary mb-2">개인정보 관련 문의</h3>
          <p className="text-sm text-text-secondary">
            이메일:{' '}
            <a href="mailto:riroan@naver.com" className="inline-flex min-h-11 items-center text-accent-blue hover:underline">
              riroan@naver.com
            </a>
          </p>
        </div>
      </LegalSection>
    </LegalPage>
  );
}
