const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 6000;
const DEFAULT_MODEL = "@cf/meta/llama-3.2-3b-instruct";
const SYSTEM_PROMPT =
  "You are AzidovexAI, a fast, helpful, and concise AI assistant. When writing code, reusable prompts, or file contents (scripts, configs, HTML, Markdown, templates), wrap them in a fenced code block with a label (such as ```python, ```html, ```prompt, or ```markdown) and keep the output concise so it completes cleanly.";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function jsonError(
  status: number,
  error: string,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify({ error }), { status, headers });
}

function extractErrorDetails(err: unknown): {
  code?: number;
  message: string;
} {
  if (err && typeof err === "object") {
    const record = err as Record<string, unknown>;
    const code = typeof record.code === "number" ? record.code : undefined;
    const message =
      err instanceof Error
        ? err.message
        : typeof record.message === "string"
          ? record.message
          : String(err);
    return { code, message };
  }
  return { message: String(err) };
}

function mapWorkersAiError(err: unknown): { status: number; message: string } {
  const { code, message } = extractErrorDetails(err);
  const matchedCode =
    code ??
    (() => {
      const match = message.match(/\b(3036|3040|5035)\b/);
      return match ? Number(match[1]) : undefined;
    })();

  switch (matchedCode) {
    case 3036:
      return {
        status: 429,
        message:
          "Daily free AI allowance (10,000 Neurons) has been used up. It resets automatically at 00:00 UTC.",
      };
    case 3040:
      return {
        status: 503,
        message: "AI capacity is temporarily busy. Please try again in a moment.",
      };
    case 5035:
      return {
        status: 403,
        message:
          "The configured AI model requires a paid plan. Switch AI_MODEL to a free-tier model.",
      };
    default:
      return {
        status: 502,
        message: "Unable to reach the AI service right now. Please try again.",
      };
  }
}

async function handleChatRequest(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return jsonError(405, "Method not allowed. Use POST.", { Allow: "POST" });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Invalid JSON payload.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError(400, "Request body must be a JSON object.");
  }

  const rawMessages = (body as Record<string, unknown>).messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return jsonError(400, "Request must include a non-empty messages array.");
  }

  const validMessages: ChatMessage[] = [];
  for (const entry of rawMessages) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return jsonError(400, "Each message must be an object.");
    }

    const { role, content } = entry as Record<string, unknown>;
    if (typeof content !== "string") {
      return jsonError(400, "Each message must include a string content field.");
    }

    if (role !== "user" && role !== "assistant") {
      continue;
    }

    const trimmed = content.trim();
    if (trimmed.length === 0) {
      return jsonError(400, "Message content cannot be empty.");
    }

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      return jsonError(
        400,
        `Each message must be at most ${MAX_MESSAGE_LENGTH} characters.`,
      );
    }

    validMessages.push({ role, content: trimmed });
  }

  const recent = validMessages.slice(-MAX_MESSAGES);
  if (recent.length === 0 || recent[recent.length - 1].role !== "user") {
    return jsonError(400, "The last message must be from the user.");
  }

  const model = (env.AI_MODEL || DEFAULT_MODEL).trim() as keyof AiModels;

  try {
    const result = await env.AI.run(model, {
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...recent],
      max_tokens: 512,
      stream: true,
    });

    if (!(result instanceof ReadableStream)) {
      console.error(
        JSON.stringify({
          message: "workers_ai_unexpected_response",
          model,
        }),
      );
      return jsonError(502, "Unexpected AI response format.");
    }

    return new Response(result, {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    const details = extractErrorDetails(err);
    console.error(
      JSON.stringify({
        message: "workers_ai_error",
        model,
        code: details.code,
        error: details.message,
      }),
    );
    const mapped = mapWorkersAiError(err);
    return jsonError(mapped.status, mapped.message);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat") {
      return handleChatRequest(request, env);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
