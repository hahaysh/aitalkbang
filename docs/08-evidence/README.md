# 실제 증거 수집 절차

## 원칙

작업이 진행되는 동안 실제 화면과 결과를 수집합니다. 주요 milestone마다 서로 다른 의미의 스크린샷 3장 이상을 `screenshots/`에 보관하고 관련 개발일지·학습 자료에서 링크합니다. 구현, 테스트, 문서와 관련 스크린샷을 사람이 검토하기 전에는 milestone을 완료로 표시하지 않습니다. 캡처가 불가능하면 이유와 미완료 상태를 기록합니다.

## 절차

1. 캡처할 행동, 화면, 기대 결과와 연결할 문서를 정합니다. 가능한 경우 작업 전·후를 각각 촬영합니다.
2. API key, token, password, 개인·고객 데이터, 사설 endpoint, 민감한 브라우저 탭이나 알림을 화면과 URL에서 제거합니다. 안전하게 제거할 수 없으면 캡처하지 않습니다.
3. 브라우저는 가능하면 Playwright의 실제 페이지 스크린샷을 사용합니다. IDE·터미널·클라우드 포털은 실제 환경에서 수동 캡처할 수 있습니다. 도식·모의 화면을 실제 결과처럼 제출하지 않습니다.
4. `m<단계>-<순번>-<내용>.png` 형식으로 저장하고 이미지를 열어 내용과 민감정보를 확인합니다. 불가피한 편집이 있다면 무엇을 편집했는지 기록하고 결과를 왜곡하지 않습니다.
5. 캡처 시점(UTC), 도구, 대상, 무엇을 증명하는지와 한계를 개발일지에 적고 상대 경로로 연결합니다. 증거는 해당 시점만 증명하며 현재 상태나 테스트 성공을 자동으로 증명하지 않습니다.
6. 화면뿐 아니라 명령·실제 결과·오류·해결책을 문서화합니다. 원본 출력의 비밀정보를 저장하지 않습니다.

`diagrams/`는 명시된 설계 도식, `test-evidence/`는 안전하게 공유 가능한 실제 테스트 결과를 보관합니다. 자동 캡처 코드나 추가 도구는 환경과 권한을 검증한 뒤에만 도입합니다.

## M0 캡처

2026-12-15 UTC에 Playwright로 실제 공개 GitHub 페이지를 촬영했습니다. 당시 화면이며 이후 상태와 다를 수 있습니다.

| 증거 | 실제 대상과 의미 |
| --- | --- |
| [m0-01-empty-repository.png](screenshots/m0-01-empty-repository.png) | 초기 빈 저장소 |
| [m0-02-foundation-issue.png](screenshots/m0-02-foundation-issue.png) | 생성 당시 기반 구축 이슈와 완료 기준 |
| [m0-03-foundation-milestone.png](screenshots/m0-03-foundation-milestone.png) | 생성 당시 M0와 연결된 이슈 |
| [m0-04-architecture-document.png](screenshots/m0-04-architecture-document.png) | 로컬 아키텍처 Markdown 원문 |
| [m0-05-published-foundation.png](screenshots/m0-05-published-foundation.png) | 첫 게시 후 원격 저장소와 README |

두 번째 화면은 이후 이슈 범위를 갱신하기 전 모습입니다. 네 번째 화면은 Markdown 원문이며 실제 실행된 시스템이나 렌더링된 아키텍처 다이어그램이 아닙니다. 이 화면들은 앱, VS Code, 테스트 또는 Azure 배포가 동작한다는 증거가 아닙니다. 해당 활동을 실제로 수행할 때 별도 수집합니다.
