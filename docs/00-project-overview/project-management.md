# GitHub 작업 관리

## 현재 상태

2026-12-15에 초기 저장소가 비어 있음을 확인한 뒤, 승인받은 기반 구축 이슈 [#1](https://github.com/hahaysh/aitalkbang/issues/1)과 [M0 milestone](https://github.com/hahaysh/aitalkbang/milestone/1)을 만들고 연결했습니다. 사람의 최종 검토가 남아 있어 둘 다 열려 있습니다. 확인 당시 저장소에 연결된 GitHub Project는 없었습니다.

## 운영 전략 — 제안

1. 작업·버그마다 목표, 범위, 재현 또는 완료 조건, 테스트와 문서·증거를 이슈에 기록하고 해당 milestone에 연결합니다.
2. 이후 단계의 milestone은 범위와 우선순위를 사람과 합의한 뒤 생성합니다. 날짜를 임의로 확정하지 않습니다.
3. GitHub Projects 도입이 승인되면 `Backlog → Ready → In Progress → Review → Done` 상태와 milestone별 보기를 사용합니다. 이 보드는 아직 생성하지 않았습니다.
4. 중요한 변경은 승인된 push 후 pull request로 검토합니다. 저장소에 PR template가 있으면 따릅니다. Actions는 테스트 명령과 환경이 정해진 뒤 구성하고 실제 실행 결과를 기록합니다.
5. `Done`은 기능·테스트·문서·관련 스크린샷의 사람 검토를 모두 마친 상태입니다. 자동 이슈 종료나 배포는 승인 없이 하지 않습니다.

이슈 본문에는 비밀정보나 민감한 사용자 데이터를 넣지 않습니다.
