import type { ImageProtocol, TextProtocol } from '@/types/models';

export interface TextProviderMeta {
  id: string;
  name: string;
  color: string;
  needUrl: boolean;
  defaultUrl: string;
  defaultProtocol: TextProtocol;
  models: string[];
}

export interface ImageProviderMeta {
  id: string;
  name: string;
  color: string;
  needUrl: boolean;
  defaultUrl: string;
  defaultProtocol: ImageProtocol;
  models: string[];
}

export const TEXT_PROVIDERS: TextProviderMeta[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    color: '#2EA87E',
    needUrl: false,
    defaultUrl: 'https://api.openai.com/v1',
    defaultProtocol: 'openai',
    models: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'o3-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    color: '#D47B5A',
    needUrl: false,
    defaultUrl: 'https://api.anthropic.com/v1',
    defaultProtocol: 'anthropic',
    models: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-sonnet-latest'],
  },
  {
    id: 'gemini',
    name: 'Gemini (Google AI Studio)',
    color: '#5A8DEE',
    needUrl: false,
    defaultUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultProtocol: 'gemini',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
  },
  {
    id: 'vertex',
    name: 'Vertex AI (Google Cloud)',
    color: '#4B90E2',
    needUrl: true,
    defaultUrl: 'https://us-central1-aiplatform.googleapis.com/v1',
    defaultProtocol: 'gemini',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    color: '#4F6EF2',
    needUrl: false,
    defaultUrl: 'https://api.deepseek.com/v1',
    defaultProtocol: 'openai',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    color: '#7B68EE',
    needUrl: false,
    defaultUrl: 'https://openrouter.ai/api/v1',
    defaultProtocol: 'openai',
    models: ['anthropic/claude-3.7-sonnet', 'google/gemini-2.5-pro', 'deepseek/deepseek-chat-v3-0324'],
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    color: '#88929B',
    needUrl: false,
    defaultUrl: 'https://api.x.ai/v1',
    defaultProtocol: 'openai',
    models: ['grok-3', 'grok-3-mini'],
  },
  {
    id: 'zhipu',
    name: '智谱 AI',
    color: '#4C7AE8',
    needUrl: false,
    defaultUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultProtocol: 'openai',
    models: ['glm-4-plus', 'glm-4-air', 'glm-4-flash'],
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    color: '#D85E7A',
    needUrl: false,
    defaultUrl: 'https://api.minimax.chat/v1',
    defaultProtocol: 'openai',
    models: ['MiniMax-Text-01', 'abab6.5s-chat'],
  },
  {
    id: 'azure',
    name: 'Azure OpenAI',
    color: '#3B82F6',
    needUrl: true,
    defaultUrl: 'https://your-resource.openai.azure.com/openai/deployments/your-deployment',
    defaultProtocol: 'openai',
    models: ['gpt-4o', 'gpt-4o-mini'],
  },
  {
    id: 'hf',
    name: 'Hugging Face',
    color: '#EAB308',
    needUrl: false,
    defaultUrl: 'https://api-inference.huggingface.co/v1',
    defaultProtocol: 'openai',
    models: ['Qwen/Qwen2.5-72B-Instruct', 'meta-llama/Llama-3.3-70B-Instruct'],
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    color: '#6BBF59',
    needUrl: false,
    defaultUrl: 'https://integrate.api.nvidia.com/v1',
    defaultProtocol: 'openai',
    models: ['meta/llama-3.3-70b-instruct', 'deepseek-ai/deepseek-r1'],
  },
  {
    id: 'ollama',
    name: 'Ollama',
    color: '#94A3B8',
    needUrl: true,
    defaultUrl: 'http://localhost:11434/v1',
    defaultProtocol: 'openai',
    models: ['qwen2.5:32b', 'deepseek-r1:14b', 'gemma3:12b'],
  },
  {
    id: 'custom',
    name: '自定义',
    color: '#8B7AE8',
    needUrl: true,
    defaultUrl: '',
    defaultProtocol: 'auto',
    models: [],
  },
];

export const IMAGE_PROVIDERS: ImageProviderMeta[] = [
  {
    id: 'seedream',
    name: '即梦 Seedream',
    color: '#5B9BD5',
    needUrl: false,
    defaultUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultProtocol: 'seedream',
    models: ['doubao-seedream-3-0-t2i-250415', 'doubao-seedream-3-0'],
  },
  {
    id: 'flux',
    name: 'Black Forest Labs (Flux)',
    color: '#94A3B8',
    needUrl: false,
    defaultUrl: 'https://api.bfl.ml/v1',
    defaultProtocol: 'flux',
    models: ['flux-pro-1.1', 'flux-pro-1.1-ultra', 'flux-dev'],
  },
  {
    id: 'openai-img',
    name: 'OpenAI Image',
    color: '#2EA87E',
    needUrl: false,
    defaultUrl: 'https://api.openai.com/v1',
    defaultProtocol: 'openai',
    models: ['gpt-image-1', 'dall-e-3'],
  },
  {
    id: 'imagen',
    name: 'Google Imagen',
    color: '#5A8DEE',
    needUrl: false,
    defaultUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultProtocol: 'imagen',
    models: ['imagen-3.0-generate-002'],
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    color: '#7B68EE',
    needUrl: false,
    defaultUrl: 'https://api.siliconflow.cn/v1',
    defaultProtocol: 'openai',
    models: ['black-forest-labs/FLUX.1-schnell', 'Kwai-Kolors/Kolors'],
  },
  {
    id: 'comfyui',
    name: 'ComfyUI / SD WebUI',
    color: '#D47B5A',
    needUrl: true,
    defaultUrl: 'http://localhost:8188',
    defaultProtocol: 'comfyui',
    models: ['animagine-xl-4.0.safetensors', 'sd_xl_base_1.0.safetensors'],
  },
  {
    id: 'custom',
    name: '自定义',
    color: '#8B7AE8',
    needUrl: true,
    defaultUrl: '',
    defaultProtocol: 'auto',
    models: [],
  },
];

export function getTextProvider(id: string): TextProviderMeta {
  return TEXT_PROVIDERS.find((p) => p.id === id) ?? TEXT_PROVIDERS[TEXT_PROVIDERS.length - 1];
}

export function getImageProvider(id: string): ImageProviderMeta {
  return IMAGE_PROVIDERS.find((p) => p.id === id) ?? IMAGE_PROVIDERS[IMAGE_PROVIDERS.length - 1];
}
