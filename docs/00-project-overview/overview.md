# 프로젝트 개요

**상태: In Progress — 기반 구축.** 애플리케이션 기능은 모두 Planned입니다.

## 목표

사람과 여러 AI agent가 하나의 방에서 대화하고, 서로의 의견을 검토하며, 제한된 횟수의 토론을 거쳐 결과를 정리하는 웹 플랫폼을 만듭니다. 동시에 설계부터 테스트와 배포까지를 한국어 기술 교육 자료로 남깁니다.

## 사용자와 시나리오

- 학습자: provider와 agent를 설정하고 토론 결과 및 그 구현 과정을 학습합니다.
- 진행자: 주제와 agent 역할, 라운드 및 예산을 정하고 토론을 시작·중지합니다.
- 운영자: 접근, 장애, 사용량과 비밀정보 관리 상태를 확인합니다.

예상 흐름은 방 생성 → 주제·역할·제한 설정 → 사람 또는 agent 발언 → 토론·검토 → moderator 요약 → 기록과 보고서 확인입니다. 현재 동작하는 흐름이 아니라 목표 시나리오입니다.

## 향후 기능 — Planned

OpenAI, Anthropic, Azure AI Foundry/Azure OpenAI, Google Gemini, Perplexity(API 제공 여부 확인 필요) 및 custom OpenAI-compatible endpoint를 후보로 둡니다. Provider별 지원 기능은 실제 API와 인증 정책을 확인한 후 결정합니다. agent 성격 설정, 대화방, 대화·broadcast·자율·대화형 모드, 다중 라운드, moderator, 합의, 이력, token·비용 추적과 보고서를 단계적으로 검토합니다.

API 비용 폭주와 무한 루프 방지를 필수 요구사항으로 취급합니다. 보안, provider의 데이터 정책, 접근 제어, 사용자에게 고지할 비용 한계와 장애 복구도 구현 전 검토가 필요합니다.

## 상태 정의

- **Verified**: 해당 구현과 명시된 테스트가 실제 수행되고 결과가 기록됨.
- **In Progress**: 구현 또는 검증·검토가 진행 중.
- **Planned**: 제안되었지만 아직 구현·검증되지 않음.

참고: [로드맵](roadmap.md), [아키텍처](../01-architecture/proposal.md), [운영 계획](project-management.md).
