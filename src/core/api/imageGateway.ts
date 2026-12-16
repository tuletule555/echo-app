import type { Asset, ImageApiConfig, ImageProtocol } from '@/types/models';
import { echoFetchBlob, echoFetchText } from '@/core/transport/transport';
import { getImageProvider } from './providers';

function cleanBaseUrl(raw: string, fallback: string): string {
  return (raw || fallback || '').trim().replace(/\/+$/, '');
}

export function resolveImageProtocol(api: ImageApiConfig): Exclude<ImageProtocol, 'auto'> {
  if (api.protocol && api.protocol !== 'auto') return api.protocol;
  const prov = getImageProvider(api.provider);
  if (prov.defaultProtocol !== 'auto') return prov.defaultProtocol;
  const urlLower = (api.url || '').toLowerCase();
  if (urlLower.includes('bfl.ml') || urlLower.includes('bfl.ai')) return 'flux';
  if (urlLower.includes('generativelanguage.googleapis.com')) return 'imagen';
  if (urlLower.includes(':8188') || urlLower.includes('comfy')) return 'comfyui';
  if (urlLower.includes('volces.com')) return 'seedream';
  return 'openai';
}

export function buildIllustrationPrompt(params: {
  paragraphText: string;
  bookTitle: string;
  genre: string;
  styleName: string;
  characters: Asset[];
}): string {
  const charVisuals = params.characters
    .filter((c) => c.type === 'character' && params.paragraphText.includes(c.name))
    .map((c) => c.characterData?.appearancePrompt || `${c.name}: ${c.bio}`)
    .slice(0, 2);

  return [
    `Atmospheric literary book illustration, ${params.genre}, aesthetic mood: ${params.styleName}.`,
    `Scene excerpt: ${params.paragraphText.slice(0, 260)}`,
    charVisuals.length ? `Characters in scene: ${charVisuals.join('; ')}` : '',
    'Soft mist lighting, restrained editorial illustration palette, painterly cinematic composition, no text, no watermark.',
  ]
    .filter(Boolean)
    .join(' ');
}

function base64ToBlob(b64: string, mimeType = 'image/png'): Blob {
  const cleaned = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function defaultComfyWorkflow(prompt: string, ckptName: string): Record<string, unknown> {
  return {
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: Math.floor(Math.random() * 1_000_000_000),
        steps: 24,
        cfg: 6.5,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: ['5', 0],
      },
    },
    '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: ckptName || 'sd_xl_base_1.0.safetensors' } },
    '5': { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 640, batch_size: 1 } },
    '6': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['4', 1] } },
    '7': {
      class_type: 'CLIPTextEncode',
      inputs: { text: 'text, watermark, lowres, blurry, deformed', clip: ['4', 1] },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'echo_ill', images: ['8', 0] } },
  };
}

export interface GenerateImageResult {
  blob?: Blob;
  remoteUrl?: string;
  mimeType: string;
  prompt: string;
}

async function fetchImageBlobOrFallback(
  url: string,
  signal?: AbortSignal
): Promise<{ blob?: Blob; remoteUrl: string; mimeType: string }> {
  try {
    const res = await echoFetchBlob({ url, method: 'GET', signal, timeoutMs: 25000 });
    return { blob: res.blob, remoteUrl: url, mimeType: res.mimeType };
  } catch {
    // Web browsers often block cross-origin fetch() on static image CDNs that lack CORS headers,
    // while native <img> tags display the exact same URL directly without CORS issues.
    return { remoteUrl: url, mimeType: 'image/png' };
  }
}

/**
 * Unified Image Generation State Machine:
 * - Synchronous direct: OpenAI Image, Volcengine Seedream, SiliconFlow, Google Imagen, Custom OpenAI-compat
 * - Async polling: Black Forest Labs Flux, ComfyUI
 */
export async function generateIllustration(options: {
  api: ImageApiConfig;
  prompt: string;
  signal?: AbortSignal;
  onStage?: (stageLabel: string) => void;
}): Promise<GenerateImageResult> {
  const { api, prompt, signal, onStage } = options;
  const protocol = resolveImageProtocol(api);
  const prov = getImageProvider(api.provider);
  const baseUrl = cleanBaseUrl(api.url, prov.defaultUrl);

  if (!baseUrl) {
    throw new Error('生图接口地址为空，请先在「API 连接池 → 生图模型」中配置');
  }
  if (!api.key && protocol !== 'comfyui' && api.provider !== 'custom') {
    throw new Error('生图 API 密钥为空，请先在「API 连接池 → 生图模型」中配置');
  }

  onStage?.('正在提交绘制任务…');

  // 1. Google Imagen synchronous :predict
  if (protocol === 'imagen') {
    const modelPath = api.model.startsWith('models/') ? api.model : `models/${api.model}`;
    const url = `${baseUrl}/${modelPath}:predict?key=${encodeURIComponent(api.key)}`;
    const res = await echoFetchText({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio: '16:9' },
      }),
      signal,
    });
    if (!res.ok) throw new Error(`Imagen 生图失败 (HTTP ${res.status}): ${res.text.slice(0, 180)}`);
    const parsed = JSON.parse(res.text) as {
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
    };
    const pred = parsed.predictions?.[0];
    if (!pred?.bytesBase64Encoded) throw new Error('Imagen 未返回图像数据');
    const mimeType = pred.mimeType || 'image/png';
    return { blob: base64ToBlob(pred.bytesBase64Encoded, mimeType), mimeType, prompt };
  }

  // 2. Black Forest Labs Flux asynchronous polling state machine
  if (protocol === 'flux') {
    const endpoint = `${baseUrl}/${api.model || 'flux-pro-1.1'}`;
    const submitRes = await echoFetchText({
      url: endpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-key': api.key,
      },
      body: JSON.stringify({ prompt, width: 1024, height: 576 }),
      signal,
    });
    if (!submitRes.ok) {
      throw new Error(`Flux 提交任务失败 (HTTP ${submitRes.status}): ${submitRes.text.slice(0, 180)}`);
    }
    const job = JSON.parse(submitRes.text) as { id?: string; polling_url?: string };
    const pollUrl = job.polling_url || `${baseUrl}/get_result?id=${encodeURIComponent(job.id || '')}`;

    for (let attempt = 1; attempt <= 45; attempt++) {
      onStage?.(`绘制渲染中 (${attempt * 2}s)…`);
      await sleep(2000, signal);
      const pollRes = await echoFetchText({
        url: pollUrl,
        method: 'GET',
        headers: { 'x-key': api.key },
        signal,
      });
      if (!pollRes.ok) continue;
      const state = JSON.parse(pollRes.text) as {
        status?: string;
        result?: { sample?: string };
      };
      if (state.status === 'Ready' && state.result?.sample) {
        onStage?.('正在加载高清插画…');
        const img = await fetchImageBlobOrFallback(state.result.sample, signal);
        return { ...img, prompt };
      }
      if (state.status === 'Error' || state.status === 'Content Moderated') {
        throw new Error(`Flux 生成中止：${state.status}`);
      }
    }
    throw new Error('Flux 生图任务轮询超时');
  }

  // 3. ComfyUI asynchronous polling state machine
  if (protocol === 'comfyui') {
    let workflow: Record<string, unknown>;
    if (api.comfyWorkflowJson?.trim()) {
      workflow = JSON.parse(api.comfyWorkflowJson.replace(/\{\{prompt\}\}/g, JSON.stringify(prompt).slice(1, -1))) as Record<string, unknown>;
    } else {
      workflow = defaultComfyWorkflow(prompt, api.model);
    }

    const submitRes = await echoFetchText({
      url: `${baseUrl}/prompt`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow }),
      signal,
    });
    if (!submitRes.ok) throw new Error(`ComfyUI 提交失败 (HTTP ${submitRes.status})`);
    const { prompt_id: promptId } = JSON.parse(submitRes.text) as { prompt_id?: string };
    if (!promptId) throw new Error('ComfyUI 未返回 prompt_id');

    for (let attempt = 1; attempt <= 60; attempt++) {
      onStage?.(`ComfyUI 渲染中 (${attempt * 2}s)…`);
      await sleep(2000, signal);
      const histRes = await echoFetchText({ url: `${baseUrl}/history/${promptId}`, method: 'GET', signal });
      if (!histRes.ok) continue;
      const hist = JSON.parse(histRes.text) as Record<
        string,
        { outputs?: Record<string, { images?: Array<{ filename: string; subfolder?: string; type?: string }> }> }
      >;
      const record = hist[promptId];
      if (!record?.outputs) continue;
      for (const nodeOut of Object.values(record.outputs)) {
        const firstImg = nodeOut.images?.[0];
        if (firstImg?.filename) {
          onStage?.('正在拉取渲染结果…');
          const q = new URLSearchParams({
            filename: firstImg.filename,
            subfolder: firstImg.subfolder || '',
            type: firstImg.type || 'output',
          });
          const img = await fetchImageBlobOrFallback(`${baseUrl}/view?${q.toString()}`, signal);
          return { ...img, prompt };
        }
      }
    }
    throw new Error('ComfyUI 生成轮询超时');
  }

  // 4. OpenAI-compatible & Volcengine Ark Seedream & SiliconFlow synchronous `/images/generations`
  const endpoint = baseUrl.endsWith('/images/generations')
    ? baseUrl
    : `${baseUrl}/images/generations`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (api.key) headers.Authorization = `Bearer ${api.key}`;

  const bodyPayload: Record<string, unknown> = {
    model: api.model,
    prompt,
    size: protocol === 'seedream' ? '1280x720' : '1024x1024',
  };
  if (api.provider === 'openai-img' && api.model === 'dall-e-3') {
    bodyPayload.response_format = 'b64_json';
  }

  const res = await echoFetchText({
    url: endpoint,
    method: 'POST',
    headers,
    body: JSON.stringify(bodyPayload),
    signal,
    timeoutMs: 90000,
  });

  if (!res.ok) {
    throw new Error(`生图请求失败 (HTTP ${res.status}): ${res.text.slice(0, 200)}`);
  }

  const parsed = JSON.parse(res.text) as {
    data?: Array<{ b64_json?: string; url?: string }>;
    images?: Array<{ url?: string; b64_json?: string }>;
    url?: string;
  };

  const first = parsed.data?.[0] ?? parsed.images?.[0];
  const directUrl = first?.url || parsed.url;
  if (first?.b64_json) {
    return { blob: base64ToBlob(first.b64_json, 'image/png'), mimeType: 'image/png', prompt };
  }
  if (directUrl) {
    onStage?.('正在保存氛围插画…');
    const img = await fetchImageBlobOrFallback(directUrl, signal);
    return { ...img, prompt };
  }

  throw new Error('生图接口未返回有效图片链接或 Base64 数据');
}

export async function pingImageApi(api: ImageApiConfig): Promise<{
  ok: boolean;
  latencyLabel: string;
  error?: string;
}> {
  const protocol = resolveImageProtocol(api);
  const prov = getImageProvider(api.provider);
  const baseUrl = cleanBaseUrl(api.url, prov.defaultUrl);
  if (!baseUrl) return { ok: false, latencyLabel: '缺少地址', error: '请填写接口地址' };

  const start = performance.now();
  try {
    const probeUrl =
      protocol === 'comfyui'
        ? `${baseUrl}/system_stats`
        : protocol === 'imagen'
          ? `${baseUrl}/models?key=${encodeURIComponent(api.key)}`
          : `${baseUrl.replace(/\/images\/generations$/, '')}/models`;

    const headers: Record<string, string> = {};
    if (protocol === 'flux' && api.key) headers['x-key'] = api.key;
    else if (api.key && protocol !== 'imagen' && protocol !== 'comfyui') {
      headers.Authorization = `Bearer ${api.key}`;
    }

    const res = await echoFetchText({ url: probeUrl, method: 'GET', headers, timeoutMs: 15000 });
    const ms = Math.max(1, Math.round(performance.now() - start));
    // Some image endpoints return 404/405 on /models even when reachable & authenticated
    if (res.ok || res.status === 404 || res.status === 405) {
      return { ok: true, latencyLabel: ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms` };
    }
    return { ok: false, latencyLabel: `HTTP ${res.status}`, error: res.text.slice(0, 120) };
  } catch (err) {
    return {
      ok: false,
      latencyLabel: '连接失败',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
