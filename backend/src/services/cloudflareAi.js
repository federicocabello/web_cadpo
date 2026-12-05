const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
// Modelos que "piensan" antes de responder: necesitan más tokens de salida y más tiempo.
const REASONING_MODEL = /qwen3|gpt-oss|gemma-4|glm-|deepseek|inkling/i;

const getConfig = () => {
  const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(process.env.CLOUDFLARE_AI_API_TOKEN || '').trim();
  const gatewayId = String(process.env.CLOUDFLARE_AI_GATEWAY_ID || '').trim();
  const model = String(process.env.CLOUDFLARE_AI_MODEL || DEFAULT_MODEL).trim();

  if (!accountId || !apiToken) {
    const error = new Error('Ayrton todavía no tiene configuradas las credenciales de Cloudflare');
    error.statusCode = 503;
    throw error;
  }

  const reasoning = REASONING_MODEL.test(model);
  const maxTokens = Number(process.env.CLOUDFLARE_AI_MAX_TOKENS) || (reasoning ? 2500 : 400);
  const reasoningEffort = String(process.env.CLOUDFLARE_AI_REASONING_EFFORT || (reasoning ? 'low' : '')).trim();
  const timeoutMs = Number(process.env.CLOUDFLARE_AI_TIMEOUT_MS) || (reasoning ? 60000 : 30000);

  return { accountId, apiToken, gatewayId, model, maxTokens, reasoningEffort, timeoutMs };
};

const extractAnswer = payload => {
  const response = payload?.result || payload;
  const content = response?.choices?.[0]?.message?.content
    ?? response?.response
    ?? response?.result?.response;

  // Algunos modelos con razonamiento devuelven el "pensamiento" entre etiquetas <think>.
  const clean = typeof content === 'string' ? content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim() : '';
  if (clean) return clean;
  const error = new Error('Cloudflare no devolvió una respuesta de texto');
  error.statusCode = 502;
  throw error;
};

const extractUsage = payload => {
  const response = payload?.result || payload;
  const usage = response?.usage || payload?.usage || {};
  const inputTokens = Math.max(0, Math.round(Number(usage.prompt_tokens || usage.input_tokens || 0)));
  const outputTokens = Math.max(0, Math.round(Number(usage.completion_tokens || usage.output_tokens || 0)));
  const totalTokens = Math.max(0, Math.round(Number(usage.total_tokens || (inputTokens + outputTokens))));
  return { inputTokens, outputTokens, totalTokens };
};

const createChatCompletion = async messages => {
  const { accountId, apiToken, gatewayId, model, maxTokens, reasoningEffort, timeoutMs } = getConfig();
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`;
  const headers = {
    Authorization: `Bearer ${apiToken}`,
    'Content-Type': 'application/json',
  };
  if (gatewayId) headers['cf-aig-gateway-id'] = gatewayId;

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    const error = new Error(cause?.name === 'TimeoutError'
      ? 'Ayrton tardó demasiado en responder'
      : 'No se pudo conectar con Cloudflare AI');
    error.statusCode = 502;
    error.cause = cause;
    throw error;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false) {
    const detail = payload?.errors?.[0]?.message || payload?.error?.message || `HTTP ${response.status}`;
    const error = new Error(`Cloudflare AI rechazó la solicitud: ${detail}`);
    const dailyLimitReached = /(?:used up your daily free allocation|daily free allocation|10[,.]?000 neurons)/i.test(detail);
    error.code = dailyLimitReached ? 'CLOUDFLARE_DAILY_LIMIT' : 'CLOUDFLARE_AI_ERROR';
    error.statusCode = dailyLimitReached ? 429 : response.status === 401 || response.status === 403 ? 503 : 502;
    throw error;
  }

  return {
    answer: extractAnswer(payload),
    usage: extractUsage(payload),
    model,
  };
};

module.exports = { createChatCompletion };
