# M0 개발일지와 진행 보고서 — 2026-12-15

**상태: In Progress.** 기반 문서와 실제 증거를 작성했습니다. 사람의 최종 검토와 milestone 완료 판정은 남아 있습니다. 앱 기능과 배포는 범위에 포함하지 않았습니다.

## 요구사항과 초기 상태

목표는 다중 AI 대화 플랫폼을 구현하기 전에 재현 가능한 학습 문서, Copilot 설정, 이슈 관리 및 증거 수집 체계를 마련하는 것입니다. 우선 공식 저장소와 현재 작업 공간을 읽기 전용으로 확인했습니다.

```bash
gh repo view hahaysh/aitalkbang --json isEmpty,defaultBranchRef,hasIssuesEnabled,hasProjectsEnabled
gh api 'repos/hahaysh/aitalkbang/branches'
gh api 'repos/hahaysh/aitalkbang/contents'
gh api 'repos/hahaysh/aitalkbang/issues?state=all'
gh api 'repos/hahaysh/aitalkbang/milestones?state=all'
```

실제 결과: 저장소는 비어 있었고 브랜치·이슈·milestone이 없었습니다. `contents`는 빈 저장소여서 HTTP 404와 `This repository is empty`를 반환했습니다. 연결된 GitHub Project와 프로젝트 checkout도 없었습니다. 이는 서비스 장애가 아닌 초기 상태였습니다. [초기 화면](../08-evidence/screenshots/m0-01-empty-repository.png)을 참고하세요.

## 계획과 결정

기반 작업, 이슈와 milestone 생성을 먼저 사람에게 제안해 승인받았습니다. 이후 사람은 권장안에 따른 push·배포 및 주요 아키텍처 선택을 명시적으로 위임했습니다. 실제 앱이 없으므로 배포나 Azure 리소스 생성은 수행하지 않았습니다.

기본 구조는 Next.js/React/TypeScript/Tailwind CSS, FastAPI, 작은 custom orchestration engine, SSE와 HTTP API, PostgreSQL, Docker 및 Azure Container Apps로 선택했습니다. 이는 **설계 선택이지 구현·검증 완료가 아닙니다**. Redis와 LangGraph는 필요할 때 재평가합니다. 선택 이유와 미결정 사항은 [ADR-0001](../01-architecture/adr/0001-initial-architecture.md)에 있습니다.

## 수행 순서

1. 별도의 세션 작업 공간에 빈 원격 저장소를 clone했습니다. Git은 `You appear to have cloned an empty repository`와 `No commits yet`을 표시했습니다.
2. [기반 구축 이슈](https://github.com/hahaysh/aitalkbang/issues/1)와 [M0 milestone](https://github.com/hahaysh/aitalkbang/milestone/1)을 만들고 연결했습니다. 초기 이슈 화면은 나중에 위임 범위를 반영해 갱신하기 전의 기록입니다.
3. 저장소 지침, 네 agent와 네 prompt를 작성하고 `docs/00`~`09`에 개요·설계·개발·검증·배포 계획·실습·증거·참고 자료를 마련했습니다.
4. 실제 공개 GitHub 화면과 로컬 아키텍처 원문을 Playwright로 캡처했습니다. 각 화면에서 공개 정보를 확인했으며 API key나 token을 넣지 않았습니다.
5. 실제 검증 방법과 결과는 [M0 검증 기록](../05-testing/foundation-validation.md)에 기록했습니다.
6. 기반 문서 첫 commit `79c2441`을 공식 저장소의 `main`에 게시하고 로컬과 원격의 commit ID가 같은지 확인했습니다. 첫 게시 이후 화면을 추가 캡처했습니다. 게시 명령은 적절한 권한과 승인이 있을 때만 다음과 같이 실행할 수 있습니다.

   ```bash
   git -c credential.helper= -c credential.helper='!gh auth git-credential' push -u origin main
   git ls-remote origin refs/heads/main
   ```

## 화면 증거

| UTC 시각 | 실제 화면 |
| --- | --- |
| 18:05:35 | [빈 저장소](../08-evidence/screenshots/m0-01-empty-repository.png) |
| 18:05:59 | [생성 당시 이슈](../08-evidence/screenshots/m0-02-foundation-issue.png) |
| 18:06:36 | [생성 당시 milestone](../08-evidence/screenshots/m0-03-foundation-milestone.png) |
| 18:16:13 | [로컬 아키텍처 Markdown 원문](../08-evidence/screenshots/m0-04-architecture-document.png) |
| 18:19:51 | [첫 게시 후 GitHub 저장소](../08-evidence/screenshots/m0-05-published-foundation.png) |

증거는 캡처 시점의 화면입니다. 네 번째는 설계 문서 원문이며 실행 결과가 아닙니다. [증거 수집 절차](../08-evidence/README.md)에 목적과 한계를 기재했습니다.

## 문제와 해결

- 빈 저장소의 contents API가 404를 반환했습니다. 응답 메시지와 `isEmpty`를 함께 확인하여 초기 상태로 판단했습니다.
- Python의 `yaml` 모듈이 없어 `ModuleNotFoundError`가 발생했습니다. 패키지를 설치하지 않고 사용 가능한 Ruby 표준 라이브러리로 frontmatter를 검사합니다.
- VS Code 공식 문서 URL의 DNS 조회가 이 환경에서 실패했습니다. GitHub 공식 custom-agent 참고 문서를 확인했지만 VS Code에서 설정을 실제로 실행해 보지는 못했습니다.

## 변경 범위와 학습 결과

- `README.md`, `.gitignore`: 현재 상태와 시작점, 환경 변수 파일 및 생성물 제외 규칙.
- `.github/`: 저장소 지침, Architect·Full-stack·QA·Trainer agent와 계획·구현·검증·학습 prompt.
- `docs/00`~`09`: 프로젝트와 기술 설명, ADR, 환경, 일지, 구현·검증·배포 안내, 실습, 스크린샷과 참고 자료.

빈 저장소의 API 응답과 도구 오류를 구분하고, Issue와 milestone 및 ADR의 역할 차이, 설계 선택과 검증 완료의 차이, 실제 증거의 시점과 한계를 학습했습니다.

## 남은 작업

사람이 문서와 다섯 화면을 검토한 뒤 이슈 및 milestone 완료 여부를 결정합니다. VS Code에서 agent·prompt 동작, 앱 및 provider 연동, 자동 CI, 비용 제한, 데이터 저장 및 Azure 배포는 모두 미검증 또는 미구현입니다. 다음 단계에서 버전과 의존성 설치 전 필요한 승인을 확인합니다.
