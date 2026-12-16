import type { GenerationParams, TextApiConfig, TextProtocol } from '@/types/models';
import type { ChatMessage } from '@/core/narrative/contextComposer';
import { echoFetchText, echoStreamRequest } from '@/core/transport/transport';
import { getTextProvider } from './providers';

function cleanBaseUrl(raw: string, fallback: string): string {
  const base = (raw || fallback || '').trim().replace(/\/+$/, '');
  return base;
}

export function resolveTextProtocol(api: TextApiConfig): Exclude<TextProtocol, 'auto'> {
  if (api.protocol && api.protocol !== 'auto') return api.protocol;
  const prov = getTextProvider(api.provider);
  if (prov.defaultProtocol !== 'auto') return prov.defaultProtocol;
  const urlLower = (api.url || '').toLowerCase();
  if (urlLower.includes('anthropic.com')) return 'anthropic';
  if (urlLower.includes('generativelanguage.googleapis.com') || urlLower.includes('aiplatform.googleapis.com')) {
    return 'gemini';
  }
  return 'openai';
}

export interface StreamTextCallbacks {
  onDelta: (delta: string) => void;
  onThinkingDelta?: (thinkingDelta: string) => void;
}

export interface StreamTextOptions {
  api: TextApiConfig;
  messages: ChatMessage[];
  params: GenerationParams;
  isAdult?: boolean;
  signal?: AbortSignal;
  callbacks: StreamTextCallbacks;
}

function parseSseFrames(
  buffer: string,
  onDataLine: (data: string) => void
): string {
  const lines = buffer.split(/\r?\n/);
  const remainder = lines.pop() ?? '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':')) continue;
    if (trimmed.startsWith('data:')) {
      const payload = trimmed.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        onDataLine(payload);
      }
    }
  }
  return remainder;
}

export async function streamTextCompletion(options: StreamTextOptions): Promise<string> {
  const { api, messages, params, isAdult, signal, callbacks } = options;
  const protocol = resolveTextProtocol(api);
  const prov = getTextProvider(api.provider);
  const baseUrl = cleanBaseUrl(api.url, prov.defaultUrl);

  if (!baseUrl) {
    throw new Error('接口地址为空，请在「全局设置 → API 连接池」中补全接口地址');
  }
  if (!api.key && api.provider !== 'ollama' && api.provider !== 'custom') {
    throw new Error('尚未填写 API 密钥，请先在「API 连接池」中配置');
  }

  let fullText = '';
  let sseBuffer = '';
  let rawFallbackBuffer = '';
  let receivedSse = false;

  const emitText = (delta: string) => {
    if (!delta) return;
    fullText += delta;
    callbacks.onDelta(delta);
  };

  const emitThinking = (delta: string) => {
    if (!delta) return;
    callbacks.onThinkingDelta?.(delta);
  };

  if (protocol === 'anthropic') {
    const systemText = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const chatMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));
    if (!chatMessages.length) {
      chatMessages.push({ role: 'user', content: '请继续。' });
    }

    const endpoint = baseUrl.endsWith('/messages') ? baseUrl : `${baseUrl}/messages`;
    await echoStreamRequest(
      {
        url: endpoint,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': api.key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: api.model,
          max_tokens: params.maxTokens,
          temperature: params.temp,
          top_p: params.topP,
          system: systemText || undefined,
          messages: chatMessages,
          stream: true,
        }),
        signal,
      },
      {
        onChunk: (chunk) => {
          rawFallbackBuffer += chunk;
          sseBuffer = parseSseFrames(sseBuffer + chunk, (data) => {
            receivedSse = true;
            try {
              const ev = JSON.parse(data) as {
                type?: string;
                delta?: { type?: string; text?: string; thinking?: string };
                error?: { message?: string };
              };
              if (ev.type === 'content_block_delta') {
                if (ev.delta?.type === 'thinking_delta' && ev.delta.thinking) {
                  emitThinking(ev.delta.thinking);
                } else if (ev.delta?.text) {
                  emitText(ev.delta.text);
                }
              } else if (ev.type === 'error' && ev.error?.message) {
                throw new Error(ev.error.message);
              }
            } catch (e) {
              if (e instanceof Error && !e.message.includes('JSON')) throw e;
            }
          });
        },
      }
    );

    if (!receivedSse && rawFallbackBuffer.trim().startsWith('{')) {
      const parsed = JSON.parse(rawFallbackBuffer) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = (parsed.content ?? []).map((c) => c.text ?? '').join('');
      emitText(text);
    }
    return fullText;
  }

  if (protocol === 'gemini') {
    const systemText = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
    if (!contents.length) {
      contents.push({ role: 'user', parts: [{ text: '请继续。' }] });
    }

    const modelPath = api.model.startsWith('models/') ? api.model : `models/${api.model}`;
    const isVertex = api.provider === 'vertex';
    const endpoint = isVertex
      ? `${baseUrl}/${modelPath}:streamGenerateContent?alt=sse`
      : `${baseUrl}/${modelPath}:streamGenerateContent?alt=sse&key=${encodeURIComponent(api.key)}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (isVertex && api.key) headers.Authorization = `Bearer ${api.key}`;

    const safetyThreshold = isAdult ? 'BLOCK_NONE' : 'BLOCK_ONLY_HIGH';
    const safetySettings = [
      'HARM_CATEGORY_HARASSMENT',
      'HARM_CATEGORY_HATE_SPEECH',
      'HARM_CATEGORY_SEXUALLY_EXPLICIT',
      'HARM_CATEGORY_DANGEROUS_CONTENT',
    ].map((category) => ({ category, threshold: safetyThreshold }));

    await echoStreamRequest(
      {
        url: endpoint,
        method: 'POST',
        headers,
        body: JSON.stringify({
          systemInstruction: systemText ? { parts: [{ text: systemText }] } : undefined,
          contents,
          generationConfig: {
            temperature: params.temp,
            topP: params.topP,
            maxOutputTokens: params.maxTokens,
          },
          safetySettings,
        }),
        signal,
      },
      {
        onChunk: (chunk) => {
          rawFallbackBuffer += chunk;
          sseBuffer = parseSseFrames(sseBuffer + chunk, (data) => {
            receivedSse = true;
            try {
              const ev = JSON.parse(data) as {
                candidates?: Array<{
                  content?: { parts?: Array<{ text?: string; thought?: boolean }> };
                }>;
              };
              const parts = ev.candidates?.[0]?.content?.parts ?? [];
              for (const part of parts) {
                if (!part.text) continue;
                if (part.thought) emitThinking(part.text);
                else emitText(part.text);
              }
            } catch {
              // ignore malformed partial frame
            }
          });
        },
      }
    );

    if (!receivedSse && rawFallbackBuffer.trim()) {
      try {
        const parsed = JSON.parse(rawFallbackBuffer) as
          | Array<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }>
          | { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of arr) {
          for (const part of item.candidates?.[0]?.content?.parts ?? []) {
            if (part.text) emitText(part.text);
          }
        }
      } catch {
        // ignore
      }
    }
    return fullText;
  }

  // Default: OpenAI-compatible protocol (OpenAI, DeepSeek, OpenRouter, Grok, Zhipu, MiniMax, Azure, Ollama, Custom)
  const isAzure = api.provider === 'azure';
  const endpoint = isAzure
    ? baseUrl.includes('chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions?api-version=2024-06-01`
    : baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (isAzure) {
    headers['api-key'] = api.key;
  } else if (api.key) {
    headers.Authorization = `Bearer ${api.key}`;
  }
  if (api.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://echo.app';
    headers['X-Title'] = 'Echo Narrative';
  }

  await echoStreamRequest(
    {
      url: endpoint,
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: api.model,
        messages,
        temperature: params.temp,
        top_p: params.topP,
        max_tokens: params.maxTokens,
        stream: true,
      }),
      signal,
    },
    {
      onChunk: (chunk) => {
        rawFallbackBuffer += chunk;
        sseBuffer = parseSseFrames(sseBuffer + chunk, (data) => {
          receivedSse = true;
          try {
            const ev = JSON.parse(data) as {
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  reasoning_content?: string | null;
                  reasoning?: string | null;
                };
                message?: { content?: string | null };
              }>;
            };
            const choice = ev.choices?.[0];
            const reasoning = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning;
            if (reasoning) emitThinking(reasoning);
            const content = choice?.delta?.content ?? choice?.message?.content;
            if (content) emitText(content);
          } catch {
            // ignore non-JSON SSE keepalives
          }
        });
      },
    }
  );

  // Graceful fallback if an OpenAI relay returned a non-streamed JSON completion
  if (!receivedSse && rawFallbackBuffer.trim().startsWith('{')) {
    const parsed = JSON.parse(rawFallbackBuffer) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const msg = parsed.choices?.[0]?.message;
    if (msg?.reasoning_content) emitThinking(msg.reasoning_content);
    if (msg?.content) emitText(msg.content);
  }

  return fullText;
}

export async function completeText(
  api: TextApiConfig,
  messages: ChatMessage[],
  params: GenerationParams,
  signal?: AbortSignal
): Promise<string> {
  return streamTextCompletion({
    api,
    messages,
    params,
    signal,
    callbacks: { onDelta: () => {} },
  });
}

export async function fetchAvailableTextModels(api: TextApiConfig): Promise<string[]> {
  const protocol = resolveTextProtocol(api);
  const prov = getTextProvider(api.provider);
  const baseUrl = cleanBaseUrl(api.url, prov.defaultUrl);

  if (!baseUrl) {
    return prov.models;
  }

  if (protocol === 'gemini') {
    const url = `${baseUrl}/models?key=${encodeURIComponent(api.key)}`;
    const res = await echoFetchText({ url, method: 'GET' });
    if (!res.ok) throw new Error(`拉取失败 (HTTP ${res.status})`);
    const parsed = JSON.parse(res.text) as { models?: Array<{ name?: string }> };
    const list = (parsed.models ?? [])
      .map((m) => (m.name || '').replace(/^models\//, ''))
      .filter((n) => n.includes('gemini'));
    return list.length ? list : prov.models;
  }

  if (protocol === 'anthropic') {
    const url = `${baseUrl}/models`;
    const res = await echoFetchText({
      url,
      method: 'GET',
      headers: {
        'x-api-key': api.key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!res.ok) throw new Error(`拉取失败 (HTTP ${res.status})`);
    const parsed = JSON.parse(res.text) as { data?: Array<{ id?: string }> };
    const list = (parsed.data ?? []).map((m) => m.id || '').filter(Boolean);
    return list.length ? list : prov.models;
  }

  // OpenAI-compatible GET /models
  const headers: Record<string, string> = {};
  if (api.provider === 'azure') headers['api-key'] = api.key;
  else if (api.key) headers.Authorization = `Bearer ${api.key}`;

  const url = `${baseUrl.replace(/\/chat\/completions$/, '')}/models`;
  const res = await echoFetchText({ url, method: 'GET', headers });
  if (!res.ok) throw new Error(`拉取失败 (HTTP ${res.status})`);
  const parsed = JSON.parse(res.text) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string }>;
  };
  const list = parsed.data
    ? parsed.data.map((m) => m.id || '').filter(Boolean)
    : (parsed.models ?? []).map((m) => m.id || m.name || '').filter(Boolean);
  return list.length ? list : prov.models;
}

export async function pingTextApi(api: TextApiConfig): Promise<{
  ok: boolean;
  latencyLabel: string;
  error?: string;
}> {
  const start = performance.now();
  try {
    await fetchAvailableTextModels(api);
    const ms = Math.max(1, Math.round(performance.now() - start));
    return { ok: true, latencyLabel: ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms` };
  } catch (err) {
    // Fallback probe: some providers block GET /models but accept chat/completions
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('HTTP 404') || msg.includes('HTTP 405')) {
      try {
        const s2 = performance.now();
        await completeText(
          api,
          [{ role: 'user', content: 'hi' }],
          { contextK: 8, maxTokens: 8, temp: 0.1, topP: 1 }
        );
        const ms = Math.max(1, Math.round(performance.now() - s2));
        return { ok: true, latencyLabel: ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms` };
      } catch (e2) {
        return {
          ok: false,
          latencyLabel: '连接失败',
          error: e2 instanceof Error ? e2.message : String(e2),
        };
      }
    }
    return { ok: false, latencyLabel: '连接失败', error: msg };
  }
}
