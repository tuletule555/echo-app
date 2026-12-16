import { Capacitor } from '@capacitor/core';
import { EchoHttpStream } from './echoHttpStreamPlugin';
import { makeId } from '@/core/narrative/storyTree';

export interface TransportRequest {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface TransportResponse {
  ok: boolean;
  status: number;
  text: string;
  contentType: string;
}

function isDevProxyAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(import.meta.env?.DEV) &&
    !Capacitor.isNativePlatform()
  );
}

async function fetchViaDevProxy(req: TransportRequest): Promise<Response> {
  return fetch('/__echo_proxy', {
    method: 'POST',
    headers: {
      'Content-Type': req.headers?.['Content-Type'] || 'application/json',
      'X-Echo-Target-Url': req.url,
      'X-Echo-Method': req.method || 'GET',
      'X-Echo-Forward-Headers': JSON.stringify(req.headers || {}),
    },
    body: req.method === 'GET' ? undefined : req.body,
    signal: req.signal,
  });
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function echoFetchText(req: TransportRequest): Promise<TransportResponse> {
  const method = req.method || 'GET';
  const headers = req.headers || {};

  if (Capacitor.isNativePlatform()) {
    const res = await EchoHttpStream.request({
      url: req.url,
      method,
      headers,
      body: req.body,
      responseType: 'text',
      timeoutMs: req.timeoutMs ?? 60000,
    });
    const ct =
      res.headers['content-type'] ||
      res.headers['Content-Type'] ||
      'application/json';
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      text: res.data,
      contentType: ct,
    };
  }

  let res: Response;
  try {
    res = await fetch(req.url, {
      method,
      headers,
      body: method === 'GET' ? undefined : req.body,
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal?.aborted) throw err;
    if (isDevProxyAvailable()) {
      res = await fetchViaDevProxy(req);
    } else {
      throw new Error(
        `网络请求失败（可能受浏览器 CORS 限制，建议在 iOS 原生壳或配置允许跨域的中转地址）：${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const text = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    text,
    contentType: res.headers.get('content-type') || '',
  };
}

export async function echoFetchBlob(req: TransportRequest): Promise<{ blob: Blob; mimeType: string }> {
  const method = req.method || 'GET';
  const headers = req.headers || {};

  if (Capacitor.isNativePlatform()) {
    const res = await EchoHttpStream.request({
      url: req.url,
      method,
      headers,
      body: req.body,
      responseType: 'base64',
      timeoutMs: req.timeoutMs ?? 90000,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`下载图片失败 (HTTP ${res.status})`);
    }
    const mimeType =
      res.headers['content-type'] || res.headers['Content-Type'] || 'image/png';
    const bytes = base64ToUint8Array(res.data);
    return { blob: new Blob([new Uint8Array(bytes)], { type: mimeType }), mimeType };
  }

  let res: Response;
  try {
    res = await fetch(req.url, {
      method,
      headers,
      body: method === 'GET' ? undefined : req.body,
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal?.aborted) throw err;
    if (isDevProxyAvailable()) {
      res = await fetchViaDevProxy(req);
    } else {
      throw err;
    }
  }
  if (!res.ok) {
    throw new Error(`下载图片失败 (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  return { blob, mimeType: blob.type || res.headers.get('content-type') || 'image/png' };
}

export interface StreamHandlers {
  onChunk: (chunk: string) => void;
}

/**
 * Unified streaming HTTP transport:
 * - Native iOS/Android: EchoHttpStream native URLSession / OkHttp streaming (zero CORS).
 * - Web/PWA: fetch ReadableStream with dev-proxy fallback during local development.
 */
export async function echoStreamRequest(
  req: TransportRequest,
  handlers: StreamHandlers
): Promise<{ status: number; contentType: string }> {
  const method = req.method || 'POST';
  const headers = req.headers || {};

  if (Capacitor.isNativePlatform()) {
    const requestId = makeId('req');
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanups: Array<() => void> = [];

      const cleanup = () => {
        for (const fn of cleanups) {
          try {
            fn();
          } catch {
            // ignore
          }
        }
      };

      const onAbort = () => {
        EchoHttpStream.abortStream({ requestId }).catch(() => {});
        if (!settled) {
          settled = true;
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
        }
      };

      if (req.signal?.aborted) {
        onAbort();
        return;
      }
      req.signal?.addEventListener('abort', onAbort, { once: true });
      cleanups.push(() => req.signal?.removeEventListener('abort', onAbort));

      Promise.all([
        EchoHttpStream.addListener('chunk', (ev) => {
          if (ev.requestId === requestId && !settled) {
            handlers.onChunk(ev.data);
          }
        }),
        EchoHttpStream.addListener('end', (ev) => {
          if (ev.requestId === requestId && !settled) {
            settled = true;
            cleanup();
            resolve({ status: ev.status, contentType: 'text/event-stream' });
          }
        }),
        EchoHttpStream.addListener('error', (ev) => {
          if (ev.requestId === requestId && !settled) {
            settled = true;
            cleanup();
            reject(new Error(ev.message || `HTTP ${ev.status ?? 0}`));
          }
        }),
      ])
        .then((handles) => {
          for (const h of handles) cleanups.push(() => h.remove());
          return EchoHttpStream.startStream({
            requestId,
            url: req.url,
            method,
            headers,
            body: req.body,
          });
        })
        .catch((err) => {
          if (!settled) {
            settled = true;
            cleanup();
            reject(err);
          }
        });
    });
  }

  let res: Response;
  try {
    res = await fetch(req.url, {
      method,
      headers,
      body: req.body,
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal?.aborted) throw err;
    if (isDevProxyAvailable()) {
      res = await fetchViaDevProxy(req);
    } else {
      throw new Error(
        `无法连接到模型接口（可能是网络异常或跨域 CORS 拦截）：${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = errText.slice(0, 260);
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } | string; message?: string };
      if (typeof parsed.error === 'string') msg = parsed.error;
      else if (parsed.error?.message) msg = parsed.error.message;
      else if (parsed.message) msg = parsed.message;
    } catch {
      // keep raw snippet
    }
    throw new Error(`HTTP ${res.status}${msg ? ` · ${msg}` : ''}`);
  }

  if (!res.body) {
    const full = await res.text();
    if (full) handlers.onChunk(full);
    return { status: res.status, contentType };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const decoded = decoder.decode(value, { stream: true });
      if (decoded) handlers.onChunk(decoded);
    }
    const tail = decoder.decode();
    if (tail) handlers.onChunk(tail);
  } finally {
    reader.releaseLock();
  }

  return { status: res.status, contentType };
}
