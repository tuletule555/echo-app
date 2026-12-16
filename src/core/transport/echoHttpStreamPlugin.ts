import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeStreamStartOptions {
  requestId: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

export interface NativeRequestOptions {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  responseType?: 'text' | 'base64';
  timeoutMs?: number;
}

export interface NativeRequestResult {
  status: number;
  headers: Record<string, string>;
  data: string;
}

export interface EchoHttpStreamPlugin {
  request(options: NativeRequestOptions): Promise<NativeRequestResult>;
  startStream(options: NativeStreamStartOptions): Promise<{ status: number }>;
  abortStream(options: { requestId: string }): Promise<void>;
  addListener(
    eventName: 'chunk',
    listenerFunc: (event: { requestId: string; data: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'end',
    listenerFunc: (event: { requestId: string; status: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'error',
    listenerFunc: (event: { requestId: string; message: string; status?: number }) => void
  ): Promise<PluginListenerHandle>;
}

export const EchoHttpStream = registerPlugin<EchoHttpStreamPlugin>('EchoHttpStream');
