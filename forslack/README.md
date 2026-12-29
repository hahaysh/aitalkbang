# wagl-slack-bot — picklebot (@picklebot) Slack 봇

Slack에서 봇을 **멘션**하거나 **DM**을 보내면 **Azure OpenAI**가 한국어로 답하는 AI 어시스턴트를
**Cloudflare Workers**에서 돌리는 Slack 봇입니다.

| 항목 | 내용 |
| --- | --- |
| 코드 위치 | `github.com/hahaysh/aitalkbang` 저장소의 **`forslack/`** 폴더 (PC 로컬: `C:\GitHub\aitalkbang\forslack`) |
| 실행 환경 | Cloudflare Workers (TypeScript, **런타임 의존성 0개** — Web Crypto + Fetch API만 사용) |
| AI | Azure OpenAI Chat Completions (`api-key` 헤더 인증) |
| Slack 이벤트 | `app_mention` (채널 멘션 → 스레드 답장), `message.im` (DM → 스레드 답장) |
| 보안 | Slack 서명 검증(HMAC-SHA256, 5분 리플레이 방지, 상수시간 비교), 비밀값은 Workers Secret에만 저장 |

> ⚠️ **저장소·비밀값 주의**
> - `hahaysh/aitalkbang`은 **공개(public)** 저장소입니다. 실제 토큰·키·시크릿 값은 절대 커밋하지 마세요.
> - 이 폴더의 `.gitignore`가 `.dev.vars`, `.env*`, `.wrangler/`, `dist/`, `node_modules/`를 막고, `.dev.vars.example`에는 **플레이스홀더만** 들어 있습니다.
> - 운영 비밀값은 Cloudflare의 `wrangler secret put`(암호화 저장)으로만 넣습니다. 코드·`wrangler.toml`·Git 기록 어디에도 남지 않습니다.
> - 이 폴더는 `hahaysh/aitalkbang` 저장소의 **`forslack/`** 폴더에 반영되어 **push 완료**된 상태입니다(2026-12-30). 2026-12-30 새벽 Cloudflare Workers 실제 배포(`https://wagl-slack-bot.hahaysh.workers.dev`)와 Slack 앱 `@picklebot` 생성·설치·Request URL Verified까지 완료했습니다(8장 참고).
> - 별도 `hahaysh/wagl-slack-bot` 저장소를 새로 만들지 않고, `hahaysh/aitalkbang` → `forslack/` 폴더에 모읍니다.

---

## 1. 파일 구성

```
forslack/                       ← 이 폴더가 그대로 aitalkbang/forslack/ 이 됩니다
├── src/
│   └── index.ts                Cloudflare Worker 본체 (의존성 0개, 서명검증·AI호출·Slack 답장)
├── slack-app-manifest.json     api.slack.com/apps 에 붙여넣는 App Manifest (복붙 1분 컷)
├── wrangler.toml               Workers 설정 (name, compatibility_date, [vars] 비비밀 기본값)
├── package.json                devDependencies(typescript·wrangler·workers-types)와 스크립트
├── package-lock.json           devDependencies 버전 고정(npm install 산출물, 커밋 권장)
├── tsconfig.json               엄격 타입 체크 (strict, noUnused*, noImplicitReturns)
├── .dev.vars.example           로컬 개발용 6개 환경변수 플레이스홀더
├── .gitignore                  비밀값·빌드 산출물 커밋 차단
└── README.md                   이 문서
```

### npm 스크립트

| 명령 | 하는 일 |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` 엄격 타입 체크 |
| `npm run build` | `wrangler deploy --dry-run --outdir dist` (배포 없이 번들·검증) |
| `npm run check` | typecheck → build 순서로 검증 |
| `npm run dev` | `wrangler dev` 로컬 실행 (`.dev.vars` 사용) |
| `npm run deploy` | `wrangler deploy` 실제 배포 |
| `npm run tail` | `wrangler tail wagl-slack-bot` 실시간 로그 |

---

## 2. 동작 흐름

```
Slack (Events API)
   │  POST /slack/events  (X-Slack-Signature, X-Slack-Request-Timestamp)
   ▼
┌─ Cloudflare Worker ──────────────────────────────────────────────┐
│ 1. 서명 검증: HMAC-SHA256("v0:{ts}:{rawBody}"), 5분 리플레이 차단  │
│    · 실패 → 401 / 서명 없음 → 401                                  │
│ 2. url_verification → challenge 즉시 그대로 반환 (200)             │
│ 3. X-Slack-Retry-Num 있음 → 200 OK 즉시 반환 (중복 답장 방지)       │
│ 4. bot_id / subtype / 봇 자신 user 메시지 → 200 OK 즉시 무시        │
│    (무한 루프 방지)                                                 │
│ 5. 200 OK 즉시 반환 → 나머지는 ctx.waitUntil()로 비동기 처리         │
│       ├─ 스레드 맥락 읽기 (conversations.replies, 최근 12개)          │
│       ├─ Azure OpenAI Chat Completions (timeout 25s, AbortController) │
│       └─ chat.postMessage: 원본 메시지의 thread_ts 스레드에 답장        │
│          · 실패 시 고정 안내 문구, 비밀값·스택트레이스 노출 금지          │
└───────────────────────────────────────────────────────────────────┘
```

- `GET /health` → `{"ok":true,"service":"wagl-slack-bot","version":"0.1.0","configured":true}` (설정 완료 여부만 노출)
- 봇 표시 이름: 앱 이름 `picklebot`, 멘션 핸들 `@picklebot` (`display_information.name = "picklebot"`, `features.bot_user.display_name = "picklebot"`). 워커 이름 `wagl-slack-bot`·폴더명 `forslack`·`request_url`은 배포 주소라 그대로 유지합니다.
- 대화 맥락: 같은 스레드 안에서 이어집니다(최근 12개 메시지를 Azure에 함께 전달). 새 스레드/새 DM 첫 메시지는 새 대화로 시작합니다.
- 답장은 항상 **원본 메시지의 스레드**(`thread_ts || ts`)에 달립니다. 채널의 다른 사람 메시지에는 반응하지 않습니다.

---

## 3. 5단계 배포 가이드

### 0. 사전 준비물

- **Node.js 22.19+** 와 npm (Wrangler 4가 요구)
- **Cloudflare 계정** (무료 플랜 가능, Workers 무료 한도: 하루 10만 요청)
- **Slack 워크스페이스** 관리자(앱 설치·승인 권한)
- **Azure OpenAI 리소스와 모델 배포** — 아래 "개인 Azure 구독 확인"을 먼저!

> ⚠️ **개인 Azure 구독 확인 (시작 전 꼭)**
> - 이 봇은 **대표님 본인 명의의 개인 Azure 구독**의 Azure OpenAI 리소스를 사용합니다. 회사·기관 구독이나 다른 사람의 리소스를 쓰지 않도록 Azure Portal 오른쪽 위에서 **디렉터리(테넌트)와 구독(Subscription) 이름**을 먼저 확인하세요.
> - **Azure OpenAI 리소스 만들기**: Azure Portal → *Azure OpenAI* (또는 Azure AI Foundry) → 리소스 만들기 → 지역 선택(한국 내 리소스가 없다면 Japan East, East US 등) → 만든 뒤 **Keys and Endpoint**에서 *KEY 1*과 *Endpoint*를 복사.
> - **모델 배포(Deployment)**: 리소스 → *Model deployments*(또는 AI Foundry의 Deployments)에서 모델(예: `gpt-4o-mini`)을 배포하고 **배포 이름(Deployment name)**을 확인하세요. 배포 이름은 모델 이름과 다를 수 있으니 **배포 이름 그대로** `AZURE_OPENAI_DEPLOYMENT`에 넣습니다.
> - **비용**: 종량제(토큰당 과금)입니다. 실험 전에 **Cost Management → 예산(Budget) 알림**을 걸어 두는 것을 권장합니다. 신규 구독 무료 크레딧이 있어도 기간·한도를 확인하세요.
> - **모델 호환**: 모델/API 버전에 따라 `max_tokens` 대신 `max_completion_tokens`를 요구하거나 `temperature`를 거부할 수 있습니다. 이 봇은 Azure의 400 오류 힌트를 보고 **자동으로 한 번씩 재시도**합니다. 계속 실패하면 `wrangler.toml`의 `AI_TOKEN_PARAM`, `AI_TEMPERATURE`, `AI_MAX_TOKENS`를 조정하세요.

### 1단계 — Azure OpenAI 값 4개 준비

Azure Portal에서 아래 4개를 메모합니다(절대 파일·채팅에 실제 값을 남기지 말고, `wrangler secret put` 입력 프롬프트에 바로 붙여넣으세요).

| 이름 | 어디서 | 예시 |
| --- | --- | --- |
| `AZURE_OPENAI_ENDPOINT` | 리소스 → Keys and Endpoint → Endpoint | `https://my-resource.openai.azure.com` |
| `AZURE_OPENAI_API_KEY` | 리소스 → Keys and Endpoint → KEY 1 | (비밀) |
| `AZURE_OPENAI_DEPLOYMENT` | Model deployments → 배포 이름 | `gpt-4o-mini` |
| `AZURE_OPENAI_API_VERSION` | 리소스에서 지원하는 Chat Completions 버전 | `2024-10-21` |

`AZURE_OPENAI_DEPLOYMENT`와 `AZURE_OPENAI_API_VERSION`은 비밀이 아니므로 `wrangler.toml`의 `[vars]`에 기본값으로 둡니다. 배포 이름이 다르면 여기서 고치세요.

```toml
[vars]
AZURE_OPENAI_API_VERSION = "2024-10-21"
AZURE_OPENAI_DEPLOYMENT = "gpt-4o-mini"
AI_MAX_TOKENS = "1024"
AI_TIMEOUT_MS = "25000"
```

### 2단계 — Cloudflare Workers 배포하고 Worker URL 확보

```bash
cd C:\GitHub\aitalkbang\forslack    # 이 저장소의 forslack/ 폴더
npm install                         # devDependencies만 설치 (런타임 의존성 0개)
npm run check                       # tsc --noEmit + wrangler dry-run 검증
npx wrangler login                  # 브라우저로 Cloudflare 로그인
npm run deploy                      # wrangler deploy
```

- 배포 출력에 나오는 URL을 기록합니다: `https://wagl-slack-bot.hahaysh.workers.dev`
  - 이 계정의 workers.dev 서브도메인은 `hahaysh`입니다(Cloudflare 대시보드 → **Workers & Pages → Your subdomain**에서도 확인).
- 헬스체크: `curl https://wagl-slack-bot.hahaysh.workers.dev/health`
  - `{"ok":true,"service":"wagl-slack-bot","version":"0.1.0","configured":false}` — 아직 비밀값을 넣기 전이라 `configured:false`가 정상입니다.
- (선택) 로컬 실행: `.dev.vars.example`을 `.dev.vars`로 복사해 실제 값을 채우고 `npm run dev`.

### 3단계 — Slack 앱 만들기 (Manifest 붙여넣기)

1. <https://api.slack.com/apps> → **Create New App** → **From an app manifest** → 워크스페이스 선택.
2. `slack-app-manifest.json`은 이미 실제 배포 주소(`https://wagl-slack-bot.hahaysh.workers.dev/slack/events`)로 갱신되어 있습니다. **JSON 전체를 그대로 붙여넣기** → Next → **Create**.
   - 앱 이름: `picklebot`, 멘션 핸들: `@picklebot`
   - 이벤트 구독: `app_mention`, `message.im`
   - Bot scopes: `app_mentions:read`, `channels:history`, `im:history`, `im:read`, `im:write`, `chat:write`
   - Manifest로 만든 앱의 `request_url`은 **아직 검증되지 않은 상태**입니다. 4단계에서 직접 Verify 합니다.
3. **Basic Information → App Credentials → Signing Secret → Show** → 복사.
4. **Install App → Install to Workspace → 허용** → **Bot User OAuth Token**(`xoxb-...`) 복사.
   - 이 토큰이 `SLACK_BOT_TOKEN`입니다. 스코프를 바꾸면 Install App에서 **Reinstall**이 필요합니다.

> 💡 Manifest 저장이 `invalid_manifest`로 거부되면 Slack이 보여 주는 `errors` 메시지를 확인하세요(예: 이모지·특수문자가 들어간 이름). 이름만 바꾸면 통과합니다.

### 4단계 — Worker 비밀값 등록 + Slack Event Subscriptions 검증

Worker에 비밀값 4종을 넣습니다(각 명령이 값을 물어보면 붙여넣고 Enter).

```bash
npx wrangler secret put SLACK_SIGNING_SECRET    # 3단계 Signing Secret
npx wrangler secret put SLACK_BOT_TOKEN         # 3단계 xoxb-... 토큰
npx wrangler secret put AZURE_OPENAI_ENDPOINT   # https://<리소스>.openai.azure.com
npx wrangler secret put AZURE_OPENAI_API_KEY    # Azure OpenAI KEY 1
```

- 운영에서는 이 4개만 secret으로 넣습니다. `AZURE_OPENAI_DEPLOYMENT`·`AZURE_OPENAI_API_VERSION`은 비밀이 아니므로 `wrangler.toml [vars]`에 둡니다. **같은 이름을 secret과 `[vars]`에 동시에 넣지 마세요.**
- 등록 후 확인: `curl https://wagl-slack-bot.hahaysh.workers.dev/health` → `"configured":true`
- 이제 Slack 앱 설정 → **App Manifest**(또는 **Event Subscriptions**)에서 Request URL
  `https://wagl-slack-bot.hahaysh.workers.dev/slack/events` 옆의 **Verify**를 누릅니다.
  - Slack이 `url_verification` challenge를 보내고, Worker가 서명을 검증한 뒤 challenge를 그대로 돌려주면 **Verified** 초록 체크가 뜹니다.
  - 계속 실패하면: `configured:true`인지, `request_url`의 주소 오타, `SLACK_SIGNING_SECRET` 값 오타를 확인하세요.
- 스코프·이벤트 구독을 바꾼 뒤에는 Slack의 **Install App → Reinstall**로 워크스페이스에 다시 설치해야 반영됩니다.

### 5단계 — 초대·테스트·운영

- **채널**: 봇을 초대 `/invite @picklebot` → `@picklebot 와글넷 이번 주 할 일 정리해 줘` → 원본 메시지 **스레드**에 답장이 달립니다.
- **DM**: Slack 앱 목록에서 `picklebot` 검색 → 메시지 보내기 → 원본 메시지 스레드에 답장이 달립니다.
- **스레드 맥락**: 같은 스레드에서 다시 `@picklebot`을 부르거나 DM 스레드에서 이어서 말하면 최근 12개 메시지를 맥락으로 답합니다.
- **로그**: `npm run tail` (`wrangler tail wagl-slack-bot`) — 요청 오류 코드·상태만 보이고 비밀값은 찍히지 않습니다.
- **비밀값 교체**: `npx wrangler secret put <이름>` 을 다시 실행하면 즉시 반영됩니다.
- **업데이트 배포**: 코드를 고친 뒤 `npm run check` → `npm run deploy`.

---

## 4. 환경변수 정리

| 이름 | 필수 | 저장 방법 | 설명 |
| --- | --- | --- | --- |
| `SLACK_BOT_TOKEN` | ✅ | **secret** | Bot User OAuth Token (`xoxb-...`) |
| `SLACK_SIGNING_SECRET` | ✅ | **secret** | Slack 요청 서명 검증 |
| `AZURE_OPENAI_ENDPOINT` | ✅ | **secret** | `https://<리소스>.openai.azure.com` (끝 `/openai`는 붙지 않아도 됨) |
| `AZURE_OPENAI_API_KEY` | ✅ | **secret** | Azure OpenAI KEY |
| `AZURE_OPENAI_DEPLOYMENT` | ✅ | `wrangler.toml [vars]` | 모델 **배포 이름** (모델 이름 아님) |
| `AZURE_OPENAI_API_VERSION` | ✅ | `wrangler.toml [vars]` | 예: `2024-10-21` |
| `AI_MAX_TOKENS` | – | `[vars]` | 답변 최대 토큰 수 (기본 `1024`) |
| `AI_TIMEOUT_MS` | – | `[vars]` | Azure 요청 타임아웃 ms (기본 `25000`, 최대 `30000`) |
| `AI_TEMPERATURE` | – | `[vars]` 또는 생략 | 0~2. 비워 두면 요청에 보내지 않음(추론 모델 호환) |
| `AI_TOKEN_PARAM` | – | `[vars]` 또는 생략 | `max_completion_tokens`(기본) / `max_tokens` |
| `SYSTEM_PROMPT` | – | secret 또는 vars | 기본 picklebot 시스템 프롬프트 덮어쓰기 |

로컬 `wrangler dev`에서는 `.dev.vars.example`을 `.dev.vars`로 복사해 위 6개 필수값을 채우면 그대로 동작합니다. (`.dev.vars`는 커밋되지 않습니다.)

---

## 5. 보안 체크리스트 (구현 완료)

- [x] **Slack 서명 검증** — `X-Slack-Request-Timestamp`가 현재와 5분 이상 차이 나면 거부(리플레이 방지), `v0:{timestamp}:{rawBody}` HMAC-SHA256, **상수시간 비교**
- [x] **URL 검증** — 서명 검증을 통과한 `url_verification`에만 challenge를 그대로 응답(plain text)
- [x] **중복 답장 방지** — `X-Slack-Retry-Num` 헤더가 있으면 처리 없이 즉시 `200 OK`; 같은 isolate 안에서는 `event_id` 중복도 10분간 기억해 무시(best-effort)
- [x] **무한 루프 방지** — `bot_id`·`subtype`·자기 자신의 user id가 있는 메시지는 즉시 무시
- [x] **3초 타임아웃 회피** — 서명 검증·challenge 응답 외에는 즉시 `200 OK`를 반환하고 AI 호출·Slack 답장은 `ctx.waitUntil()`에서 처리
- [x] **타임아웃** — Azure 요청 `AbortController` 25초(최대 30초), Slack API 10초, 스레드 맥락 5초
- [x] **비밀값 노출 금지** — 로그에는 상태 코드·오류 코드·최대 300자 메시지만 남기고 토큰/키/헤더/환경값은 절대 로그에 남기지 않음. 사용자에게는 고정 안내 문구만 전송(스택트레이스·내부 오류 본문 노출 없음)
- [x] **응답 정화** — AI 출력의 `&`, `<`, `>`를 Slack 엔티티로 이스케이프(다른 사람 멘션·링크 주입 차단), `unfurl_links:false`, `unfurl_media:false`
- [x] **저장소 위생** — `.gitignore`가 `.dev.vars`, `.dev.vars.*`(단 `.dev.vars.example`은 허용), `.env*`, `dist/`, `.wrangler/`, `node_modules/`를 차단. `.dev.vars.example`에는 플레이스홀더만
- [x] **미설정 시 안전 실패** — 필수 환경값이 비면 500(`server_not_configured`)을 돌려주고 키 **이름만** 로그에 남김
- [x] **의존성 최소화** — 런타임 의존성 0개(공급망 위험 최소), devDependencies는 타입 체크·배포 도구뿐

---

## 6. 트러블슈팅

### 3초 타임아웃 / Slack 재시도가 계속 올 때

- 설계상 서명 검증 뒤 **즉시 200**을 반환하고 AI 호출은 `ctx.waitUntil()`에서 합니다. 그래도 Slack에 타임아웃·재시도가 보이면 먼저 `npm run tail`로 실제 응답 상태를 확인하세요.
  - `401 invalid_signature` → `SLACK_SIGNING_SECRET` 불일치(값 다시 복사) 또는 서버 시계/타임스탬프 문제
  - `500 server_not_configured` → `missing env keys` 로그의 키 이름 확인
  - `200`인데 답장이 늦음 → Azure 응답이 오래 걸리는 경우. 질문을 짧게 나누고, `AI_MAX_TOKENS`를 낮추거나(추론 모델이면 오히려 `max_completion_tokens` 예산 필요), `AI_TIMEOUT_MS`를 확인하세요(최대 30000).
- `X-Slack-Retry-Num`이 붙은 재시도 요청은 **처리하지 않고 200만** 돌려줍니다(중복 답장 방지). 첫 요청이 끝내 실패해 안내 문구를 보낸 뒤 재시도가 와도 다시 답하지 않습니다.

### 봇이 자기 메시지에 답하며 무한 루프

- 코드가 `bot_id`, `subtype`, 봇 자신의 user id 메시지를 모두 무시하지만, 이벤트 구독에 `message.channels` / `message.groups` 같은 이벤트를 추가하면 루프·비용 위험이 커집니다. 구독은 **`app_mention`과 `message.im`만** 유지하세요.
- `settings.event_subscriptions.bot_events`를 바꿨다면 앱을 **Reinstall**해야 반영됩니다.

### 같은 질문에 답장이 두 번

- Slack 재시도 헤더(`X-Slack-Retry-Num`)가 있으면 무시하고, 같은 isolate 안에서는 `event_id` 중복도 거릅니다.
- Cloudflare는 요청을 여러 isolate로 보낼 수 있어 아주 드물게 중복이 가능합니다(best-effort). `npm run tail`에서 같은 `event_id`가 짧은 간격으로 두 번 처리됐는지 확인하세요. 반복된다면 KV/Durable Objects 기반 중복 방지로 확장할 수 있습니다.

### 봇이 아무 답도 하지 않음

1. `curl https://wagl-slack-bot.hahaysh.workers.dev/health` → `"configured":true` 인가?
2. `npm run tail`에 요청이 찍히는가?
   - 아무것도 안 찍힘 → Slack Event Subscriptions의 Request URL이 Verify(초록 체크) 상태인지, 이벤트 구독이 켜져 있는지(Reinstall 포함)
   - `invalid_signature` → Signing Secret 재확인
   - `chat.postMessage failed ... error=not_in_channel` → 채널에 봇 초대(`/invite @picklebot`)
   - `chat.postMessage failed ... error=missing_scope` → Manifest의 스코프 확인 후 Reinstall
   - `ai reply failed: azure_http_401` → API Key 오류 / `azure_http_404` → **배포 이름**·엔드포인트 오류 / `azure_http_429` → 할당량(TPM) 초과(잠시 뒤 재시도 또는 배포 할당량 조정)

### Azure 400 오류(파라미터)

- `max_completion_tokens`를 모르는 구형 모델·API 버전이면 봇이 자동으로 `max_tokens`로 재시도합니다. 계속되면 `wrangler.toml [vars]`에 `AI_TOKEN_PARAM = "max_tokens"`를 넣으세요.
- 추론 모델(o-series 등)은 `temperature`를 거부할 수 있어 기본값은 **temperature를 보내지 않음**입니다. `AI_TEMPERATURE`를 설정했다가 400이 나면 지우세요(봇도 자동으로 한 번 제거 후 재시도합니다).

### Wrangler 로그인·배포 문제

- `node -v`가 22.19 미만이면 Wrangler 4가 실행되지 않습니다. Node 22 LTS 이상으로 올리세요.
- `npx wrangler whoami`로 로그인 계정 확인. Cloudflare 대시보드 → Workers & Pages에서 `wagl-slack-bot`이 보이는지 확인.
- `workers_dev = true`가 `wrangler.toml`에 있으므로 `*.workers.dev` 주소가 자동으로 생깁니다. 커스텀 도메인을 붙이면 Manifest의 `request_url`도 함께 바꿔 Verify 하세요.

---

## 7. 설계 메모

- **왜 `app_mention` + `message.im`만?** 채널의 모든 메시지(`message.channels`)를 받으면 비용·프라이버시·루프 위험이 커집니다. 봇을 부른 때(`app_mention`)와 1:1 DM(`message.im`)만 받습니다.
- **왜 `thread_ts` 스레드 답장?** 채널 흐름을 어지럽히지 않고, 스레드 안에서 맥락(최근 12개)을 이어갈 수 있습니다. `conversations.replies`는 `channels:history`/`im:history` 스코프로 동작하며, 실패하면(비공개 채널 등) 맥락 없이 단일 질문으로 계속합니다.
- **왜 무상태(stateless) Workers인가?** KV·D1·Durable Objects 없이도 MVP에 충분합니다. 대화 맥락은 Slack 스레드 자체에서 읽어옵니다. 중복 이벤트 방지는 isolate 메모리 기반 best-effort입니다.
- **왜 의존성 0개인가?** 서명 검증은 Web Crypto, HTTP는 Fetch API로 충분하며, 공급망·번들 크기·취약점 표면을 줄입니다.
- **확장 아이디어(후속)**: `/wagl` 슬래시 명령, 와글넷 일일 보고 채널 알림, 사용량 로그(KV/D1), 파일 첨부 요약, 요청별 비용 기록.

## 8. 검증 상태 (2026-12-30)

`hahaysh/aitalkbang` → `forslack/`에 push 완료했고, Cloudflare Workers 실제 배포 전까지 로컬에서 확인한 결과입니다.

| 항목 | 도구/버전 | 결과 |
| --- | --- | --- |
| 타입 체크 | TypeScript 5.9.3, `@cloudflare/workers-types` 5.20261225.1, `tsc --noEmit` | ✅ 오류 0 |
| 번들·설정 검증 | Wrangler 4.177.0, `wrangler deploy --dry-run` | ✅ 통과 (업로드 24.52 KiB / gzip 7.21 KiB) |
| 실제 Workers 런타임 | `wrangler dev`(workerd)에서 `/health`, 서명 검증 challenge(200), 잘못된 서명(401) | ✅ 통과 |
| 동작 스모크 테스트 | Node 22.24.0 + 모의 fetch로 21개 시나리오(즉시 200·waitUntil, 리플레이 401, 재시도 무시, 무한루프 차단, `max_completion_tokens`→`max_tokens` 자동 재시도, 타임아웃·429·500 안전 문구, 스레드 맥락, 청크 분할, 비밀값 비노출) | ✅ 21/21 통과 |
| Slack Manifest 스키마 | Slack 공식 manifest schema v1 | ✅ 유효 |
| `.gitignore` 차단 | `.dev.vars`, `.dev.vars.local`, `.env*`, `dist/`, `.wrangler/`, `node_modules/`, `*.key` → 차단 / `.dev.vars.example` → 허용 | ✅ 확인 |

> 미검증(배포 후 확인 필요): 실제 Slack 워크스페이스에서의 Request URL Verify·초대·답장, 실제 Azure OpenAI 키로의 호출, `wrangler secret put` 실행.

### 실제 배포 결과 (2026-12-30 01:xx KST)

| 항목 | 결과 |
| --- | --- |
| Worker 이름 | `wagl-slack-bot` (Cloudflare 계정 `hahaysh@gmail.com`, account `0591ccd305717ab7280db1ec1b8f3c54`) |
| workers.dev 서브도메인 | `hahaysh` 신규 등록, `wagl-slack-bot`의 workers.dev 라우트 활성화 |
| 배포 URL | `https://wagl-slack-bot.hahaysh.workers.dev` |
| `/health` | `200` → `{"ok":true,"service":"wagl-slack-bot","version":"0.1.0","configured":true}` |
| Worker vars (plain) | `AZURE_OPENAI_ENDPOINT=https://waglnet-openai.openai.azure.com`, `AZURE_OPENAI_DEPLOYMENT=model-router`, `AZURE_OPENAI_API_VERSION=2024-10-21`, `AI_MAX_TOKENS=1024`, `AI_TIMEOUT_MS=25000` |
| Worker secrets | `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `AZURE_OPENAI_API_KEY` 3종 등록(값은 기록하지 않음) |
| Slack 앱 | `picklebot` — App ID `A0D0WCS5DNE`, 워크스페이스 `와글넷`(`T0D0QMG3TRB`), Bot user `U0D1QV52PGQ` / bot_id `B0D0F6X190F` |
| Slack 설치 | Install to Workspace 완료(봇 스코프 6종, bot events `app_mention`·`message.im`) |
| Request URL | `https://wagl-slack-bot.hahaysh.workers.dev/slack/events` → **Verified** (Event Subscriptions 저장 완료) |
| App Home | Messages 탭 켜짐 + "Allow users to send Slash commands and messages from the messages tab" 켜짐, Always Show My Bot as Online 켜짐 |
| 서명 검증 테스트 | 실제 `SLACK_SIGNING_SECRET`으로 서명한 `url_verification` → `200` + challenge 그대로 반환, 잘못된 서명 → `401 invalid_signature` |
| Slack 토큰 확인 | `auth.test` → `ok:true`, team `와글넷`, user `picklebot` |
| Azure OpenAI 호출 | `model-router`(api-version `2024-10-21`) 실제 호출 성공 — 응답 모델 `gpt-5.6-luna-2026-07-09` |
| 남은 것 | 실제 사람 계정으로 DM/@멘션 1회 테스트(메시지 전송은 대표님 확인 후), 채널 초대 `/invite @picklebot` |

- 배포는 Node가 없는 작업 환경이라 `esbuild` 번들 → Cloudflare Workers API(`PUT /accounts/{id}/workers/scripts/wagl-slack-bot`, `secrets`, `subdomain`)로 진행했습니다.

## 9. 변경 이력

- **2026-12-30 v0.1.0** — 초기 골격 생성(로컬만). Slack Events API 서명 검증·challenge·재시도 무시·무한루프 방지·`waitUntil` 비동기 답장·Azure OpenAI Chat Completions(자동 파라미터 재시도·25초 타임아웃)·스레드 맥락·Manifest·5단계 README.
- **2026-12-30 (이름 변경)** — Slack 봇 표시 이름을 **`@picklebot`**으로 확정 반영: Manifest `display_information.name`·`features.bot_user.display_name` = `picklebot`, README·시스템 프롬프트 자기소개를 `picklebot`으로 변경. 워커 이름 `wagl-slack-bot`·폴더 `forslack/`·`request_url`은 유지.
- **2026-12-30 (배포·등록)** — Cloudflare Workers 배포(`wagl-slack-bot.hahaysh.workers.dev`), 시크릿 3종 등록, Slack 앱 `picklebot`(A0D0WCS5DNE) 생성·설치·Request URL Verified. `wrangler.toml`의 `AZURE_OPENAI_DEPLOYMENT` = `model-router`, `slack-app-manifest.json`의 `request_url`을 실제 배포 주소로 갱신.
