# 개발 환경 안내

**상태: In Progress.** 현재 문서 기반만 있으며 앱 실행 환경이나 주요 의존성은 설치하지 않았습니다.

## 사전 조건

- Git과 GitHub 접근 권한. 이슈·milestone 조회에는 `gh` CLI와 적절한 권한이 있으면 편리합니다.
- VS Code와 GitHub Copilot은 권장 도구이지만 이 세션에서 실제 실행·설치 여부를 검증하지 않았습니다.
- API key, 데이터베이스, Docker 및 Azure 계정은 현재 기반 문서를 읽는 데 필요하지 않습니다.

## 최초 확인

일반적인 명령입니다. 최초 push 전에는 로컬 변경이 원격 clone에 포함되지 않습니다.

```bash
git clone https://github.com/hahaysh/aitalkbang.git
cd aitalkbang
git status --short --branch
gh issue list --repo hahaysh/aitalkbang
```

기반 구축은 빈 원격 저장소를 별도의 세션 작업 공간에 clone하여 시작했습니다. 당시 `No commits yet`과 빈 원격 경고는 최초 commit이 없는 상태를 의미했습니다.

## 문서 구조

`docs/00-project-overview`는 목적과 로드맵, `01-architecture`는 제안과 ADR, `02-environment-setup`은 환경, `03-development-log`는 일지, `04-implementation`은 구현, `05-testing`은 테스트, `06-deployment`는 배포, `07-learning-materials`는 학습 자료, `08-evidence`는 실제 증거, `09-reference`는 참고 자료를 관리합니다.

VS Code에서 저장소를 열고 Copilot Chat의 agent 선택 메뉴에서 `.github/agents/`의 역할을 선택합니다. `.github/prompts/`의 prompt는 Chat에서 해당 이름으로 호출할 수 있습니다. 이 세션에서는 VS Code 통합을 직접 실행하지 않았으므로 실제 UI 동작은 별도 검증이 필요합니다.
