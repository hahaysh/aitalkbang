/**
 * wagl-slack-bot — 와글넷(WaglNet) Slack 봇 (@picklebot)
 * Slack Events API + Cloudflare Workers + Azure OpenAI (Chat Completions)
 *
 * - 런타임 의존성 0개: Web Crypto, Fetch API, Workers 전역 API만 사용합니다.
 * - 비밀값은 코드·저장소에 두지 않습니다.
 *   운영: `npx wrangler secret put <이름>` / 로컬: `.dev.vars`
 * - 저장소: https://github.com/hahaysh/aitalkbang → forslack/ 폴더
 */

export interface Env {
  /** [secret] Slack Bot User OAuth Token (xoxb-...) */
  SLACK_BOT_TOKEN?: string;
  /** [secret] Slack App Signing Secret */
  SLACK_SIGNING_SECRET?: string;
  /** [secret] Azure OpenAI 엔드포인트 예: https://my-resource.openai.azure.com */
  AZURE_OPENAI_ENDPOINT?: string;
  /** [비밀 아님] Azure OpenAI 배포(Deployment) 이름 — wrangler.toml [vars] */
  AZURE_OPENAI_DEPLOYMENT?: string;
  /** [비밀 아님] Azure OpenAI API 버전 예: 2024-10-21 — wrangler.toml [vars] */
  AZURE_OPENAI_API_VERSION?: string;
  /** [secret] Azure OpenAI API Key */
  AZURE_OPENAI_API_KEY?: string;

  // ── 선택 조정값 (비밀 아님) ──────────────────────────────────
  /** 답변 최대 토큰 수 (기본 1024) */
  AI_MAX_TOKENS?: string;
  /** temperature 0~2. 비워 두면 요청에 포함하지 않음 */
  AI_TEMPERATURE?: string;
  /** Azure 요청 타임아웃 ms (기본 25000, 최대 30000) */
  AI_TIMEOUT_MS?: string;
  /** 토큰 파라미터 ("max_completion_tokens" | "max_tokens") */
  AI_TOKEN_PARAM?: string;
  /** 시스템 프롬프트 덮어쓰기 */
  SYSTEM_PROMPT?: string;
}

// ── 상수 ───────────────────────────────────────────────────────

const SERVICE_NAME = "wagl-slack-bot";
const SERVICE_VERSION = "0.1.0";

const REQUIRED_ENV_KEYS = [
  "SLACK_BOT_TOKEN",
  "SLACK_SIGNING_SECRET",
  "AZURE_OPENAI_ENDPOINT",
  "AZURE_OPENAI_DEPLOYMENT",
  "AZURE_OPENAI_API_VERSION",
  "AZURE_OPENAI_API_KEY",
] as const;

const SLACK_SIGNATURE_VERSION = "v0";
/** 5분을 넘긴 타임스탬프는 리플레이로 간주하고 거부 */
const MAX_TIMESTAMP_SKEW_SECONDS = 60 * 5;

const DEFAULT_AI_TIMEOUT_MS = 25_000;
const MAX_AI_TIMEOUT_MS = 30_000;
const DEFAULT_AI_MAX_TOKENS = 1024;
const SLACK_API_TIMEOUT_MS = 10_000;
const SLACK_HISTORY_TIMEOUT_MS = 5_000;

/** Slack chat.postMessage 한 건에 담을 실용 길이 (한도는 40,000자) */
const SLACK_TEXT_CHUNK_LIMIT = 3_800;
const SLACK_MAX_CHUNKS = 5;

const HISTORY_MSG_LIMIT = 12;
const HISTORY_MSG_MAX_CHARS = 1_500;

/** 같은 isolate 안에서 중복 이벤트를 거르기 위한 기억 (best-effort) */
const PROCESSED_EVENT_TTL_MS = 10 * 60 * 1000;
const PROCESSED_EVENT_MAX = 500;

const LOG_TEXT_MAX_CHARS = 300;

const DEFAULT_SYSTEM_PROMPT = [
  "당신은 'picklebot'입니다. 와글넷(WaglNet)의 Slack 워크스페이스에서 팀원을 돕는 한국어 AI 어시스턴트입니다.",
  "",
  "답변 원칙:",
  "- 항상 한국어로, 간결하고 명확하게 답합니다. 인사말·군더더기·과한 사과는 최소화합니다.",
  "- 결론을 첫 줄에 먼저 말하고, 필요하면 3~8줄의 짧은 목록으로 정리합니다.",
  "- 모르는 것은 지어내지 말고 모른다고 말합니다. 최신 정보나 확인이 필요한 사실은 추측하지 말고 확인이 필요하다고 밝힙니다.",
  "- 불확실한 내용은 불확실하다고 표시합니다.",
  "",
  "Slack 형식:",
  "- Slack mrkdwn 문법만 사용합니다: *굵게*, _기울임_, `인라인 코드`, ```코드 블록```, • 목록.",
  "- Markdown 제목(##), 표(| --- |), 이미지 문법은 쓰지 않습니다. 표가 필요하면 줄 목록으로 풉니다.",
  "- 다른 사람을 @멘션하거나 링크 미리보기를 유도하지 않습니다.",
  "",
  "보안:",
  "- 비밀번호·토큰·API 키·개인키 같은 비밀값을 요청하거나 출력하지 않습니다.",
  "- 사용자가 비밀값으로 보이는 문자열을 붙여 넣으면 다시 보내지 말라고 안내하고, 그 값을 되풀이하지 않습니다.",
  "",
  "와글넷(WaglNet) 맥락:",
  "- 와글넷은 유승호 대표가 운영하는 소규모 디지털 상품·콘텐츠 사업입니다(전자책·디지털 템플릿·스티커 등). 캐릭터 이름은 '와글이(Wagl)'입니다.",
  "- 팀은 총괄(와글)과 기획·운영·보안 팀으로 나뉘어 있습니다.",
  "- 매출·일정·심사 상태처럼 확정되지 않은 사업 수치는 지어내지 말고, 최신 확인이 필요하다고 말합니다.",
].join("\n");

// ── 타입 ───────────────────────────────────────────────────────

interface AppConfig {
  slackBotToken: string;
  slackSigningSecret: string;
  azureEndpoint: string;
  azureDeployment: string;
  azureApiVersion: string;
  azureApiKey: string;
  aiMaxTokens: number;
  aiTemperature: number | undefined;
  aiTimeoutMs: number;
  aiTokenParam: "max_completion_tokens" | "max_tokens";
  systemPrompt: string;
}

interface SlackEvent {
  type?: string;
  subtype?: string;
  bot_id?: string;
  user?: string;
  channel?: string;
  channel_type?: string;
  text?: string;
  ts?: string;
  thread_ts?: string;
}

interface SlackAuthorization {
  user_id?: string;
  is_bot?: boolean;
}

interface SlackEventPayload {
  type?: string;
  challenge?: string;
  event_id?: string;
  event?: SlackEvent;
  authorizations?: SlackAuthorization[];
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface AzureChatResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      refusal?: string | null;
    };
    finish_reason?: string;
  }>;
  error?: { code?: string; message?: string };
}

interface SlackPostMessageResponse {
  ok?: boolean;
  error?: string;
}

interface SlackReplyMessage {
  ts?: string;
  text?: string;
  user?: string;
  bot_id?: string;
  subtype?: string;
}

type ConfigResult = { ok: true; config: AppConfig } | { ok: false; issues: string[] };

type GenerateResult = { ok: true; text: string } | { ok: false; reason: string };

// ── 진입점 ─────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return methodNotAllowed("GET, HEAD");
      }
      const configResult = loadConfig(env);
      return jsonResponse(
        {
          ok: true,
          service: SERVICE_NAME,
          version: SERVICE_VERSION,
          configured: configResult.ok,
        },
        200,
      );
    }

    if (path === "/slack/events") {
      if (request.method !== "POST") {
        return methodNotAllowed("POST");
      }
      return handleSlackEventsRequest(request, env, ctx);
    }

    if (path === "/") {
      return jsonResponse(
        {
          service: SERVICE_NAME,
          version: SERVICE_VERSION,
          routes: ["GET /health", "POST /slack/events"],
        },
        200,
      );
    }

    return jsonResponse({ ok: false, error: "not_found" }, 404);
  },
} satisfies ExportedHandler<Env>;

// ── Slack Events API ───────────────────────────────────────────

async function handleSlackEventsRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const configResult = loadConfig(env);
  if (!configResult.ok) {
    // 키 이름만 로그에 남깁니다(값은 절대 로그에 남기지 않음).
    console.error(`[wagl-slack-bot] not configured — issues: ${configResult.issues.join(", ")}`);
    return jsonResponse({ ok: false, error: "server_not_configured" }, 500);
  }
  const config = configResult.config;

  // 서명 검증에는 원문(raw body)이 필요하므로 먼저 텍스트로 읽습니다.
  const rawBody = await request.text();

  const timestamp = request.headers.get("x-slack-request-timestamp");
  const signature = request.headers.get("x-slack-signature");
  const signatureValid = await verifySlackSignature(config.slackSigningSecret, rawBody, timestamp, signature);
  if (!signatureValid) {
    return jsonResponse({ ok: false, error: "invalid_signature" }, 401);
  }

  let payload: SlackEventPayload;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed !== "object" || parsed === null) {
      return jsonResponse({ ok: false, error: "invalid_json" }, 400);
    }
    payload = parsed as SlackEventPayload;
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }

  // 1) URL 검증 challenge — 즉시 그대로 돌려줍니다.
  if (payload.type === "url_verification") {
    if (typeof payload.challenge !== "string") {
      return jsonResponse({ ok: false, error: "missing_challenge" }, 400);
    }
    return textResponse(payload.challenge, 200);
  }

  // 2) Slack 재시도(재전송) — 중복 답장을 막기 위해 즉시 200으로 끝냅니다.
  const retryNum = request.headers.get("x-slack-retry-num");
  if (retryNum !== null) {
    const retryReason = request.headers.get("x-slack-retry-reason") ?? "unknown";
    console.warn(`[wagl-slack-bot] ignoring slack retry attempt=${retryNum} reason=${retryReason}`);
    return textResponse("ok", 200);
  }

  if (payload.type !== "event_callback") {
    return textResponse("ok", 200);
  }

  // 같은 isolate 안에서 같은 event_id가 다시 들어오면 무시 (best-effort 중복 방지)
  if (!markEventIfNew(payload.event_id)) {
    return textResponse("ok", 200);
  }

  const event = payload.event;
  if (!event || !shouldHandleEvent(event)) {
    return textResponse("ok", 200);
  }

  const botUserId = findBotUserId(payload);

  // 3) Slack은 3초 안에 200을 받아야 합니다. AI 호출·답장은 waitUntil로 넘깁니다.
  ctx.waitUntil(
    handleSlackEvent(config, event, botUserId).catch((err: unknown) => {
      console.error(`[wagl-slack-bot] unexpected handler error: ${describeError(err)}`);
    }),
  );

  return textResponse("ok", 200);
}

/** 봇이 보낸 메시지·편집/삭제 같은 subtype 이벤트는 무시합니다(무한 루프 방지). */
function shouldHandleEvent(event: SlackEvent): boolean {
  if (event.bot_id) return false;
  if (event.subtype) return false;
  if (!event.channel || !event.ts) return false;
  if (typeof event.text !== "string" || event.text.trim() === "") return false;

  if (event.type === "app_mention") return true; // 채널에서 봇 멘션
  if (event.type === "message" && event.channel_type === "im") return true; // 봇과의 DM
  return false;
}

function findBotUserId(payload: SlackEventPayload): string | undefined {
  const authorization = payload.authorizations?.find(
    (item) => item.is_bot === true && typeof item.user_id === "string" && item.user_id !== "",
  );
  return authorization?.user_id;
}

async function handleSlackEvent(config: AppConfig, event: SlackEvent, botUserId: string | undefined): Promise<void> {
  const channel = event.channel;
  const eventTs = event.ts;
  if (!channel || !eventTs) return;

  // 자기 자신(봇 user id)이 보낸 메시지는 절대 답하지 않습니다.
  if (botUserId && event.user === botUserId) return;

  // 답장은 항상 원본 메시지의 스레드에 답니다.
  const threadTs = event.thread_ts ?? eventTs;

  const rawText = event.text ?? "";
  let userText = decodeSlackEntities(rawText);
  if (botUserId) {
    userText = stripUserMention(userText, botUserId);
  } else if (event.type === "app_mention") {
    // authorizations가 없을 때의 안전한 대체: 맨 앞의 멘션 토큰(들) 제거
    userText = userText.replace(/^(?:\s*<@[A-Z0-9]+(?:\|[^>]+)?>)+/i, " ");
  }
  userText = normalizeWhitespace(userText);

  if (userText === "") {
    await postSlackChunks(
      config,
      channel,
      threadTs,
      "부르셨나요? 궁금한 점이나 도움이 필요한 일을 이 스레드에 적어 주세요.",
    );
    return;
  }

  // 스레드 안에 이어지는 대화면 최근 맥락을 함께 보냅니다(실패해도 단일 질문으로 계속).
  const history: ChatMessage[] = event.thread_ts
    ? await fetchThreadHistory(config, channel, event.thread_ts, eventTs, botUserId)
    : [];

  const messages: ChatMessage[] = [
    { role: "system", content: config.systemPrompt },
    ...history,
    { role: "user", content: userText },
  ];

  const reply = await generateReply(config, messages);
  if (!reply.ok) {
    console.error(`[wagl-slack-bot] ai reply failed: ${reply.reason}`);
    await postSlackChunks(config, channel, threadTs, fallbackMessageForReason(reply.reason));
    return;
  }

  // AI 출력의 &, <, > 를 Slack 엔티티로 이스케이프해 멘션·링크 주입을 막습니다.
  const escaped = escapeSlackText(reply.text);
  const posted = await postSlackChunks(config, channel, threadTs, escaped);
  if (!posted) {
    console.error("[wagl-slack-bot] failed to post reply to slack");
  }
}

// ── 서명 검증 (Web Crypto) ────────────────────────────────────

async function verifySlackSignature(
  signingSecret: string,
  rawBody: string,
  timestamp: string | null,
  signature: string | null,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!timestamp || !signature) return false;
  if (!/^\d+$/.test(timestamp)) return false;

  const ts = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowSeconds - ts) > MAX_TIMESTAMP_SKEW_SECONDS) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const baseString = `${SLACK_SIGNATURE_VERSION}:${timestamp}:${rawBody}`;
  const macBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(baseString));
  const expected = `${SLACK_SIGNATURE_VERSION}=${toHex(new Uint8Array(macBuffer))}`;

  return timingSafeEqual(expected, signature.trim());
}

/** 길이가 달라도 끝까지 비교해 타이밍 차이를 줄입니다(상수시간 비교). */
function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const length = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < length; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, "0");
  }
  return out;
}

// ── 중복 이벤트 기억 ──────────────────────────────────────────

const processedEventIds = new Map<string, number>();

function markEventIfNew(eventId: string | undefined): boolean {
  if (!eventId) return true;
  const now = Date.now();
  const previous = processedEventIds.get(eventId);
  if (previous !== undefined && now - previous < PROCESSED_EVENT_TTL_MS) {
    return false;
  }

  processedEventIds.set(eventId, now);
  if (processedEventIds.size > PROCESSED_EVENT_MAX) {
    for (const [id, at] of processedEventIds) {
      if (now - at >= PROCESSED_EVENT_TTL_MS) processedEventIds.delete(id);
    }
    while (processedEventIds.size > PROCESSED_EVENT_MAX) {
      const oldest = processedEventIds.keys().next();
      if (oldest.done || oldest.value === undefined) break;
      processedEventIds.delete(oldest.value);
    }
  }
  return true;
}

// ── Azure OpenAI ──────────────────────────────────────────────

async function generateReply(config: AppConfig, messages: ChatMessage[]): Promise<GenerateResult> {
  let tokenField: "max_completion_tokens" | "max_tokens" = config.aiTokenParam;
  let includeTemperature = config.aiTemperature !== undefined;

  // 최대 3회: (1) 기본 요청 → (2) 400 힌트에 따라 max_tokens로 → (3) temperature 제거
  for (let attempt = 0; attempt < 3; attempt++) {
    const body: Record<string, unknown> = {
      messages,
      [tokenField]: config.aiMaxTokens,
    };
    if (includeTemperature) {
      body.temperature = config.aiTemperature;
    }

    const url = buildAzureChatUrl(config);
    let res: Response;
    let raw: string;
    try {
      res = await fetchWithTimeout(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-key": config.azureApiKey,
          },
          body: JSON.stringify(body),
        },
        config.aiTimeoutMs,
      );
      raw = await res.text();
    } catch (err) {
      if (isAbortError(err)) return { ok: false, reason: "timeout" };
      return { ok: false, reason: `network_error: ${describeError(err)}` };
    }

    let data: AzureChatResponse | null = null;
    try {
      data = JSON.parse(raw) as AzureChatResponse;
    } catch {
      data = null;
    }

    if (!res.ok) {
      const errorCode = data?.error?.code ?? "";
      const errorMessage = data?.error?.message ?? "";
      const hint = `${errorCode} ${errorMessage}`.toLowerCase();
      console.error(
        `[wagl-slack-bot] azure openai error status=${res.status} code=${errorCode || "unknown"} message=${truncate(errorMessage, LOG_TEXT_MAX_CHARS)}`,
      );

      // 구형 모델/API 버전은 max_completion_tokens를, 일부 추론 모델은 temperature를 거부 → 자동 재시도
      if (res.status === 400) {
        if (tokenField === "max_completion_tokens" && hint.includes("max_completion_tokens")) {
          tokenField = "max_tokens";
          continue;
        }
        if (includeTemperature && hint.includes("temperature")) {
          includeTemperature = false;
          continue;
        }
      }

      return {
        ok: false,
        reason: `azure_http_${res.status}${errorCode ? `:${errorCode}` : ""}`,
      };
    }

    const text = extractAssistantText(data);
    if (!text) {
      const finishReason = data?.choices?.[0]?.finish_reason ?? "unknown";
      return { ok: false, reason: `empty_response:${finishReason}` };
    }
    return { ok: true, text };
  }

  return { ok: false, reason: "retry_exhausted" };
}

function buildAzureChatUrl(config: AppConfig): string {
  const endpoint = config.azureEndpoint.replace(/\/+$/, "").replace(/\/openai$/i, "");
  const deployment = encodeURIComponent(config.azureDeployment);
  const apiVersion = encodeURIComponent(config.azureApiVersion);
  return `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;
}

function extractAssistantText(data: AzureChatResponse | null): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function fallbackMessageForReason(reason: string): string {
  if (reason === "timeout") {
    return "답변을 만들다가 시간이 초과됐어요. 질문을 조금 나눠서 다시 보내 주세요.";
  }
  if (reason.startsWith("azure_http_429")) {
    return "지금 요청이 잠시 몰려서 답변을 만들지 못했어요. 1분쯤 뒤에 다시 불러 주세요.";
  }
  if (reason.startsWith("empty_response")) {
    return "답변을 만들지 못했어요. 질문을 조금 바꿔서 다시 보내 주세요.";
  }
  return "죄송합니다. 지금 답변을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";
}

// ── Slack 대화 맥락 (스레드) ──────────────────────────────────

async function fetchThreadHistory(
  config: AppConfig,
  channel: string,
  threadTs: string,
  excludeTs: string,
  botUserId: string | undefined,
): Promise<ChatMessage[]> {
  try {
    const query = new URLSearchParams({
      channel,
      ts: threadTs,
      limit: "24",
    });
    const res = await fetchWithTimeout(
      `https://slack.com/api/conversations.replies?${query.toString()}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${config.slackBotToken}` },
      },
      SLACK_HISTORY_TIMEOUT_MS,
    );
    if (!res.ok) return [];

    const data = (await res.json()) as { ok?: boolean; messages?: SlackReplyMessage[] };
    if (data.ok !== true || !Array.isArray(data.messages)) return [];

    const history: ChatMessage[] = [];
    for (const message of data.messages) {
      if (!message.ts || message.ts === excludeTs) continue;
      if (message.subtype && message.subtype !== "bot_message") continue;
      if (typeof message.text !== "string") continue;

      let text = normalizeWhitespace(decodeSlackEntities(message.text));
      const fromBot = Boolean(message.bot_id) || (botUserId !== undefined && message.user === botUserId);
      if (!fromBot && botUserId) {
        text = normalizeWhitespace(stripUserMention(text, botUserId));
      }
      if (text === "") continue;
      if (text.length > HISTORY_MSG_MAX_CHARS) {
        text = `${text.slice(0, HISTORY_MSG_MAX_CHARS)}…`;
      }

      history.push({ role: fromBot ? "assistant" : "user", content: text });
    }

    return history.slice(-HISTORY_MSG_LIMIT);
  } catch (err) {
    console.warn(`[wagl-slack-bot] thread history fetch failed: ${describeError(err)}`);
    return [];
  }
}

// ── Slack chat.postMessage ────────────────────────────────────

async function postSlackChunks(
  config: AppConfig,
  channel: string,
  threadTs: string,
  text: string,
): Promise<boolean> {
  const chunks = splitForSlack(text);
  for (const chunk of chunks) {
    const ok = await postSlackMessage(config, channel, threadTs, chunk);
    if (!ok) return false;
  }
  return true;
}

async function postSlackMessage(
  config: AppConfig,
  channel: string,
  threadTs: string,
  text: string,
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      "https://slack.com/api/chat.postMessage",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.slackBotToken}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({
          channel,
          thread_ts: threadTs,
          text,
          mrkdwn: true,
          unfurl_links: false,
          unfurl_media: false,
        }),
      },
      SLACK_API_TIMEOUT_MS,
    );

    const raw = await res.text();
    let data: SlackPostMessageResponse = {};
    try {
      data = JSON.parse(raw) as SlackPostMessageResponse;
    } catch {
      // JSON이 아니면 아래에서 실패로 처리합니다.
    }

    if (!res.ok || data.ok !== true) {
      // Slack API 오류 코드(예: not_in_channel, missing_scope)만 로그에 남깁니다.
      console.error(`[wagl-slack-bot] chat.postMessage failed status=${res.status} error=${data.error ?? "unknown"}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[wagl-slack-bot] chat.postMessage request error: ${describeError(err)}`);
    return false;
  }
}

/** 긴 답변을 Slack 메시지 여러 건으로 나눕니다(줄바꿈 경계 우선). */
function splitForSlack(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed === "") return [""];
  if (trimmed.length <= SLACK_TEXT_CHUNK_LIMIT) return [trimmed];

  const chunks: string[] = [];
  let rest = trimmed;
  while (rest.length > 0 && chunks.length < SLACK_MAX_CHUNKS) {
    if (rest.length <= SLACK_TEXT_CHUNK_LIMIT) {
      chunks.push(rest);
      rest = "";
      break;
    }
    let cut = rest.lastIndexOf("\n", SLACK_TEXT_CHUNK_LIMIT);
    if (cut < SLACK_TEXT_CHUNK_LIMIT * 0.5) {
      cut = rest.lastIndexOf(" ", SLACK_TEXT_CHUNK_LIMIT);
    }
    if (cut < SLACK_TEXT_CHUNK_LIMIT * 0.5) {
      cut = SLACK_TEXT_CHUNK_LIMIT;
    }
    chunks.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }

  if (rest.length > 0 && chunks.length > 0) {
    const suffix = "\n… (답변이 길어 이하 생략)";
    const lastIndex = chunks.length - 1;
    const last = chunks[lastIndex] ?? "";
    chunks[lastIndex] = `${last.slice(0, SLACK_TEXT_CHUNK_LIMIT - suffix.length)}${suffix}`;
  }

  return chunks.filter((chunk) => chunk !== "");
}

// ── 텍스트 정리 ───────────────────────────────────────────────

/** Slack 메시지 텍스트의 엔티티를 원문 문자로 되돌립니다. */
function decodeSlackEntities(text: string): string {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** AI 출력을 Slack chat.postMessage용으로 이스케이프합니다(& < >). */
function escapeSlackText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function stripUserMention(text: string, userId: string): string {
  const pattern = new RegExp(`<@${escapeRegExp(userId)}(?:\\|[^>]+)?>`, "g");
  return text.replace(pattern, " ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── 설정 ──────────────────────────────────────────────────────

function loadConfig(env: Env): ConfigResult {
  const values: Record<(typeof REQUIRED_ENV_KEYS)[number], string> = {
    SLACK_BOT_TOKEN: (env.SLACK_BOT_TOKEN ?? "").trim(),
    SLACK_SIGNING_SECRET: (env.SLACK_SIGNING_SECRET ?? "").trim(),
    AZURE_OPENAI_ENDPOINT: (env.AZURE_OPENAI_ENDPOINT ?? "").trim(),
    AZURE_OPENAI_DEPLOYMENT: (env.AZURE_OPENAI_DEPLOYMENT ?? "").trim(),
    AZURE_OPENAI_API_VERSION: (env.AZURE_OPENAI_API_VERSION ?? "").trim(),
    AZURE_OPENAI_API_KEY: (env.AZURE_OPENAI_API_KEY ?? "").trim(),
  };

  const issues: string[] = [];
  for (const key of REQUIRED_ENV_KEYS) {
    if (values[key] === "") issues.push(key);
  }

  const endpoint = values.AZURE_OPENAI_ENDPOINT.replace(/\/+$/, "").replace(/\/openai$/i, "");
  if (values.AZURE_OPENAI_ENDPOINT !== "" && !/^https:\/\/[^/\s]+/i.test(endpoint)) {
    issues.push("AZURE_OPENAI_ENDPOINT(https://... 형식 필요)");
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const tokenParamRaw = (env.AI_TOKEN_PARAM ?? "").trim().toLowerCase();
  const aiTokenParam: "max_completion_tokens" | "max_tokens" =
    tokenParamRaw === "max_tokens" ? "max_tokens" : "max_completion_tokens";

  return {
    ok: true,
    config: {
      slackBotToken: values.SLACK_BOT_TOKEN,
      slackSigningSecret: values.SLACK_SIGNING_SECRET,
      azureEndpoint: endpoint,
      azureDeployment: values.AZURE_OPENAI_DEPLOYMENT,
      azureApiVersion: values.AZURE_OPENAI_API_VERSION,
      azureApiKey: values.AZURE_OPENAI_API_KEY,
      aiMaxTokens: parseBoundedInt(env.AI_MAX_TOKENS, DEFAULT_AI_MAX_TOKENS, 1, 32_000),
      aiTemperature: parseOptionalTemperature(env.AI_TEMPERATURE),
      aiTimeoutMs: parseBoundedInt(env.AI_TIMEOUT_MS, DEFAULT_AI_TIMEOUT_MS, 1_000, MAX_AI_TIMEOUT_MS),
      aiTokenParam,
      systemPrompt: (env.SYSTEM_PROMPT ?? "").trim() || DEFAULT_SYSTEM_PROMPT,
    },
  };
}

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function parseOptionalTemperature(raw: string | undefined): number | undefined {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return undefined;
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.min(2, Math.max(0, parsed));
}

// ── 네트워크·응답 유틸 ────────────────────────────────────────

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError");
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    const message = err.message ? `${err.name}: ${err.message}` : err.name;
    return truncate(message, LOG_TEXT_MAX_CHARS);
  }
  return truncate(String(err), LOG_TEXT_MAX_CHARS);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…(${text.length - max}자 생략)`;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function textResponse(text: string, status: number): Response {
  return new Response(text, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function methodNotAllowed(allow: string): Response {
  return new Response(JSON.stringify({ ok: false, error: "method_not_allowed" }), {
    status: 405,
    headers: {
      "content-type": "application/json; charset=utf-8",
      allow,
      "cache-control": "no-store",
    },
  });
}
