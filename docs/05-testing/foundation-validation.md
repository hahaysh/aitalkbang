# M0 기반 검증 기록

**상태: In Progress.** 앱이나 provider 호출 테스트가 아니라 문서, Copilot frontmatter와 실제 증거에 대한 로컬 점검입니다. 최초 게시 이후에도 사람의 검토가 필요합니다.

## 재현할 점검

저장소 루트에서 실행합니다. Ruby 표준 라이브러리 `psych`를 사용하며 별도 패키지를 설치하지 않습니다.

```bash
ruby -rpsych -e '
  ARGV.each do |path|
    match = File.read(path).match(/\A---\n(.*?)\n---\n/m) or abort "frontmatter 없음: #{path}"
    data = Psych.safe_load(match[1])
    abort "description 없음: #{path}" unless data.is_a?(Hash) && data["description"].is_a?(String) && !data["description"].empty?
  end
  puts "frontmatter OK: #{ARGV.length} files"
' .github/agents/*.agent.md .github/prompts/*.prompt.md
```

```bash
python3 - <<'PY'
from pathlib import Path
from urllib.parse import unquote, urlsplit
import re

root = Path.cwd()
files = [root / "README.md"]
files += list((root / "docs").rglob("*.md"))
files += list((root / ".github").rglob("*.md"))
missing = []
checked = 0
for source in files:
    for target in re.findall(r"!?\[[^\]]+\]\(([^)]+)\)", source.read_text(encoding="utf-8")):
        parsed = urlsplit(target)
        if parsed.scheme or parsed.netloc or not parsed.path:
            continue
        checked += 1
        if not (source.parent / unquote(parsed.path)).exists():
            missing.append(f"{source.relative_to(root)}: {target}")
if missing:
    raise SystemExit("\n".join(missing))
print(f"local links OK: {checked}")
PY
```

이 간단한 검사는 외부 URL, Markdown anchor, 모든 Markdown 문법 또는 VS Code에서의 실제 동작을 검사하지 않습니다.

```bash
file docs/08-evidence/screenshots/*.png
git diff --cached --check
git check-ignore -q .env.local
git check-ignore -q apps/web/.env.local
git check-ignore -q services/api/.env
! git check-ignore -q apps/web/.env.example
```

`file`은 파일 형식과 크기를 식별할 뿐 화면 의미나 비밀정보가 없음을 보장하지 않습니다. 화면 내용은 별도로 사람이 검토해야 합니다.

## 실제 결과와 제약

2026-12-15 UTC에 로컬에서 다음을 확인했습니다.

- Ruby frontmatter 검사: `frontmatter OK: 8 files`.
- Python 상대 링크 검사: 초기 `local links OK: 41`, 게시 후 증거 추가 재검사 `local links OK: 43`. 외부 URL과 anchor는 검사하지 않았습니다.
- 초기 구조 점검: `docs/00`~`09` 디렉터리 10개와 M0 PNG 4개를 확인했습니다. 첫 게시 후 PNG 1개를 추가했습니다.
- `file` 명령: 초기 네 파일과 게시 후 추가된 파일이 각각 PNG로 식별되었습니다. 화면도 캡처 결과에서 확인했습니다.
- 스테이징된 변경에 대한 `git diff --cached --check`: 오류 없이 종료했습니다.
- `.gitignore`: root와 하위 디렉터리의 환경 변수 파일은 제외되고 `.env.example`은 제외되지 않음을 확인했습니다. 제외 규칙만으로 비밀정보 유출을 막을 수는 없습니다.
- 문서 대상 간이 패턴 검색: 대표적인 자격증명 형식과 일치하는 항목은 없었습니다. 이 검색은 모든 비밀정보를 탐지하지 못합니다.

Python `yaml` 모듈은 설치되어 있지 않아 해당 접근은 `ModuleNotFoundError`로 실패했으며 의존성을 설치하지 않았습니다. 전문 secret scanning 도구와 자동 code review·CodeQL 도구가 제공되지 않아 해당 자동 검사는 실행하지 못했습니다. 실행 가능한 범위의 별도 점검과 이미지 육안 확인이 전문 검사를 대체하지는 않습니다.

GitHub Actions, VS Code UI 동작, 앱·API·데이터베이스·Azure 테스트는 실행하지 않았습니다.
