# 기본 아키텍처

**상태: 설계 선택 완료 / 구현과 기술 검증은 Planned.** 사람의 명시적 위임에 따라 기본 구조를 선택했습니다. 아래는 구현이나 운영 검증 결과가 아닙니다.

## 목표 구조

```mermaid
flowchart LR
  Human[사람] --> Web[Next.js 웹 UI]
  Web --> API[FastAPI API]
  API --> Engine[토론 orchestration]
  Engine --> Adapters[provider adapters]
  Adapters --> Providers[AI providers]
  Engine --> Store[(PostgreSQL)]
```

| 구성 | 선택과 이유 | 남은 검증 |
| --- | --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind CSS: 웹 UI와 형식 안전성 | 버전, 렌더링 방식, 접근성 및 의존성 |
| Backend | Python, FastAPI: 비동기 API와 Python 생태계 | API 경계, 인증·권한, 운영 방식 |
| Orchestration | 작은 custom engine과 provider 중립 인터페이스 | 상태·관측성 요구가 커지면 LangGraph 재평가 |
| 실시간 | 서버→UI 이벤트는 SSE, 사용자 요청은 HTTP API | 인증, 취소, 재연결과 중복 이벤트 처리 |
| 저장 | PostgreSQL, Redis는 실제 필요 시 재평가 | 이력 보존, 보안, transaction과 확장 요구 |
| 배포 | Docker와 Azure Container Apps를 기본 후보로 선택 | 비용, 운영, 인증·네트워크 및 실제 배포 가능성 |

Provider는 공통 요청·응답과 오류 범주를 adapter에서 다루되 각 API의 기능 차이를 숨겨서 잘못 표현하지 않습니다. 외부 endpoint 주소는 SSRF와 데이터 유출 위험을 평가한 뒤 허용 정책을 정합니다. 키는 환경에 적합한 secret manager로 관리하고 로그와 스크린샷에서 제외하는 방안을 검토합니다.

## 제한과 실패 처리 — 설계 요구사항

토론마다 최대 라운드, 시간, token과 금액 예산, 취소 및 실패 종료 조건을 설정하는 방안을 검토합니다. 실행 전 예산을 예약하고 동시 요청과 재시도를 포함해 원자적으로 관리해야 합니다. 공급자별 과금, 사전 추정과 사후 사용량은 다를 수 있으므로 확실한 hard cap을 보장한다고 가정하지 않습니다. 사용량이 불명확한 요청은 명시적으로 기록하고 추가 호출을 안전하게 제한합니다. 모든 요구사항은 아직 미구현입니다.

## 제안 디렉터리

```text
aitalkbang/
  .github/              # Copilot 설정, 추후 Actions
  apps/web/             # Planned: Next.js
  services/api/         # Planned: FastAPI 및 orchestration
  infra/                # Planned: 배포 설정
  docs/                 # 00~09 주제별 학습 문서와 증거
```

앱 디렉터리는 실제 구현 단계에 만듭니다. 현재 문서 구조는 [환경 안내](../02-environment-setup/README.md)에 정리되어 있습니다. 선택 근거와 남은 검증은 [ADR-0001](adr/0001-initial-architecture.md)을 확인하세요.
