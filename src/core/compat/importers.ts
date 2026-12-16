import { strFromU8, unzipSync } from 'fflate';
import {
  decodePngCharacter,
  normalizeCharacterPayload,
  normalizeWorldbookData,
} from './pngCharaDecoder';
import { makeId } from '@/core/narrative/storyTree';
import type {
  Asset,
  PresetData,
  PresetPromptItem,
  RegexPlacement,
  RegexRuleData,
} from '@/types/models';

export interface ImportedChapter {
  title: string;
  paragraphs: Array<{ text: string; speaker?: string | null; charId?: string | null }>;
}

export type ImportResult =
  | {
      kind: 'character';
      asset: Asset;
      avatarBlob?: { blob: Blob; mimeType: string };
      embeddedWorldbook?: Asset;
    }
  | { kind: 'worldbook'; asset: Asset }
  | { kind: 'preset'; asset: Asset }
  | { kind: 'rules'; assets: Asset[] }
  | { kind: 'novel'; title: string; genre: string; chapters: ImportedChapter[]; totalChars: number }
  | { kind: 'echo-backup'; file: File };

function stripExt(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || '未命名导入';
}

export function decodeTextBufferSmart(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  // UTF-8 BOM check
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

const CHAPTER_HEADING_RE =
  /^(?:#{1,2}\s+.+|第[零一二三四五六七八九十百千万两0-9]+[章节回卷集幕部](?:[：:\s·\-].*)?|Chapter\s+\d+(?:[：:\s\-].*)?|序章(?:[：:\s·\-].*)?|楔子(?:[：:\s·\-].*)?)$/i;

export function splitNovelIntoChapters(text: string, fallbackTitle: string): ImportedChapter[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const chapters: ImportedChapter[] = [];
  let currentTitle = `第一章 · ${fallbackTitle}`;
  let bufferLines: string[] = [];

  const flush = () => {
    const rawBlock = bufferLines.join('\n').trim();
    if (!rawBlock) return;
    // Split by blank lines first; if single-spaced, split by individual non-empty lines
    let paras = rawBlock
      .split(/\n\s*\n/)
      .map((s) => s.replace(/\n+/g, ' ').trim())
      .filter(Boolean);
    if (paras.length === 1 && rawBlock.includes('\n')) {
      paras = rawBlock
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (paras.length) {
      chapters.push({
        title: currentTitle,
        paragraphs: paras.map((p) => ({ text: p })),
      });
    }
    bufferLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line && line.length <= 60 && CHAPTER_HEADING_RE.test(line)) {
      flush();
      currentTitle = line.replace(/^#{1,2}\s+/, '').trim();
    } else {
      bufferLines.push(rawLine);
    }
  }
  flush();

  if (!chapters.length) {
    chapters.push({
      title: `第一章 · ${fallbackTitle}`,
      paragraphs: [{ text: normalized.slice(0, 4000) }],
    });
  }
  return chapters;
}

function htmlToParagraphs(html: string): { title?: string; paragraphs: string[] } {
  const titleMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const stripTags = (s: string) =>
    s
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();

  const title = titleMatch ? stripTags(titleMatch[1]) : undefined;
  const paragraphs: string[] = [];
  const pMatches = html.match(/<p[^>]*>[\s\S]*?<\/p>/gi);
  if (pMatches && pMatches.length > 0) {
    for (const m of pMatches) {
      const t = stripTags(m);
      if (t) paragraphs.push(t);
    }
  } else {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyText = stripTags(bodyMatch ? bodyMatch[1] : html);
    for (const line of bodyText.split(/\n+/)) {
      const t = line.trim();
      if (t) paragraphs.push(t);
    }
  }
  return { title, paragraphs };
}

export function parseEpubBuffer(
  buffer: ArrayBuffer,
  filename: string
): { title: string; chapters: ImportedChapter[]; totalChars: number } {
  const entries = unzipSync(new Uint8Array(buffer));
  const lookup = (path: string): Uint8Array | undefined => {
    const normalized = path.replace(/^\/+/, '');
    if (entries[normalized]) return entries[normalized];
    const lower = normalized.toLowerCase();
    for (const [k, v] of Object.entries(entries)) {
      if (k.toLowerCase() === lower) return v;
    }
    return undefined;
  };

  let opfPath = '';
  const containerBytes = lookup('META-INF/container.xml');
  if (containerBytes) {
    const containerXml = strFromU8(containerBytes);
    const m = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (m) opfPath = m[1];
  }
  if (!opfPath) {
    opfPath = Object.keys(entries).find((k) => k.toLowerCase().endsWith('.opf')) ?? '';
  }

  let bookTitle = stripExt(filename);
  const chapters: ImportedChapter[] = [];
  let totalChars = 0;

  if (opfPath && lookup(opfPath)) {
    const opfXml = strFromU8(lookup(opfPath)!);
    const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    if (titleMatch && titleMatch[1].trim()) {
      bookTitle = titleMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    const manifest = new Map<string, string>();
    const itemRe = /<item\b([^>]+?)\/?\s*>/gi;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(opfXml))) {
      const attrs = m[1];
      const idM = attrs.match(/\bid=["']([^"']+)["']/i);
      const hrefM = attrs.match(/\bhref=["']([^"']+)["']/i);
      if (idM && hrefM) {
        manifest.set(idM[1], decodeURIComponent(hrefM[1]));
      }
    }

    const spineIds: string[] = [];
    const refRe = /<itemref\b([^>]+?)\/?\s*>/gi;
    while ((m = refRe.exec(opfXml))) {
      const idrefM = m[1].match(/\bidref=["']([^"']+)["']/i);
      if (idrefM) spineIds.push(idrefM[1]);
    }

    spineIds.forEach((idref) => {
      const href = manifest.get(idref);
      if (!href) return;
      const fullPath = opfDir + href.replace(/^\.\//, '');
      const raw = lookup(fullPath);
      if (!raw) return;
      const html = strFromU8(raw);
      const parsed = htmlToParagraphs(html);
      if (parsed.paragraphs.length) {
        const chTitle = parsed.title || `第${chapters.length + 1}章`;
        chapters.push({
          title: chTitle,
          paragraphs: parsed.paragraphs.map((text) => {
            totalChars += text.length;
            return { text };
          }),
        });
      }
    });
  }

  // Fallback: scan xhtml/html files in order if OPF spine yielded nothing
  if (!chapters.length) {
    const htmlKeys = Object.keys(entries)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/toc|nav/i.test(k))
      .sort();
    for (const k of htmlKeys) {
      const parsed = htmlToParagraphs(strFromU8(entries[k]));
      if (parsed.paragraphs.length) {
        chapters.push({
          title: parsed.title || `第${chapters.length + 1}章`,
          paragraphs: parsed.paragraphs.map((text) => {
            totalChars += text.length;
            return { text };
          }),
        });
      }
    }
  }

  return { title: bookTitle, chapters, totalChars };
}

function mapPlacement(raw: unknown): RegexPlacement[] {
  if (!Array.isArray(raw)) return ['ai_output'];
  const out = new Set<RegexPlacement>();
  for (const item of raw) {
    if (item === 1 || item === 'user_input') out.add('user_input');
    else if (item === 2 || item === 'ai_output') out.add('ai_output');
    else if (item === 5 || item === 6 || item === 'prompt_only') out.add('prompt_only');
  }
  return out.size ? Array.from(out) : ['ai_output'];
}

export function parsePresetJson(raw: Record<string, unknown>, baseName: string): Asset {
  const now = Date.now();
  const prompts: PresetPromptItem[] = Array.isArray(raw.prompts)
    ? (raw.prompts as Record<string, unknown>[]).map((p, idx) => ({
        identifier: String(p.identifier ?? `p-${idx}`),
        name: String(p.name ?? `Prompt ${idx + 1}`),
        role:
          p.role === 'user' || p.role === 'assistant' ? p.role : 'system',
        content: String(p.content ?? ''),
        enabled: p.enabled !== false,
        marker: Boolean(p.marker),
        injection_position:
          typeof p.injection_position === 'number' ? p.injection_position : undefined,
        injection_depth:
          typeof p.injection_depth === 'number' ? p.injection_depth : undefined,
      }))
    : [];

  let promptOrder: string[] | undefined;
  if (Array.isArray(raw.prompt_order)) {
    const first = raw.prompt_order[0] as Record<string, unknown> | string | undefined;
    if (first && typeof first === 'object' && Array.isArray(first.order)) {
      promptOrder = (first.order as Array<{ identifier?: string; enabled?: boolean }>)
        .filter((o) => o && o.enabled !== false && o.identifier)
        .map((o) => String(o.identifier));
    } else {
      promptOrder = raw.prompt_order.filter((x): x is string => typeof x === 'string');
    }
  }

  const systemParts: string[] = [];
  if (typeof raw.system_prompt === 'string' && raw.system_prompt.trim()) {
    systemParts.push(raw.system_prompt.trim());
  }
  if (typeof raw.main_prompt === 'string' && raw.main_prompt.trim()) {
    systemParts.push(raw.main_prompt.trim());
  }
  if (!systemParts.length && prompts.length) {
    const main = prompts.find((p) => p.enabled && !p.marker && p.content.trim());
    if (main) systemParts.push(main.content.trim());
  }

  const presetData: PresetData = {
    systemPrompt: systemParts.join('\n\n'),
    postHistoryInstructions:
      typeof raw.post_history_instructions === 'string'
        ? raw.post_history_instructions
        : typeof raw.jailbreak_prompt === 'string'
          ? raw.jailbreak_prompt
          : undefined,
    promptOrder,
    prompts: prompts.length ? prompts : undefined,
    temperature: typeof raw.temperature === 'number' ? raw.temperature : undefined,
    topP: typeof raw.top_p === 'number' ? raw.top_p : undefined,
    maxTokens:
      typeof raw.openai_max_tokens === 'number'
        ? raw.openai_max_tokens
        : typeof raw.max_tokens === 'number'
          ? raw.max_tokens
          : undefined,
  };

  const name = String(raw.name || baseName);
  const bio =
    (presetData.systemPrompt || `包含 ${prompts.length} 条提示词编排规则。`)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 110);

  return {
    id: makeId('pre'),
    type: 'preset',
    name,
    tag: prompts.length ? `写作预设 · ${prompts.length} 块` : '写作预设',
    bio,
    presetData,
    createdAt: now,
    updatedAt: now,
  };
}

export function parseRegexRulesJson(raw: unknown, baseName: string): Asset[] {
  const now = Date.now();
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const ruleData: RegexRuleData = {
        findRegex: String(item.findRegex ?? item.regex ?? ''),
        replaceString: String(item.replaceString ?? item.replace ?? ''),
        trimStrings: Array.isArray(item.trimStrings) ? item.trimStrings.map(String) : [],
        placement: mapPlacement(item.placement),
        disabled: Boolean(item.disabled),
        substituteRegex:
          item.substituteRegex === 1 || item.substituteRegex === 'raw'
            ? 'raw'
            : item.substituteRegex === 2 || item.substituteRegex === 'escaped'
              ? 'escaped'
              : 'none',
      };
      const name = String(item.scriptName || item.name || `${baseName}${list.length > 1 ? ` #${idx + 1}` : ''}`);
      return {
        id: makeId('reg'),
        type: 'rule',
        name,
        tag: '正则规则',
        bio: ruleData.findRegex || '自定义文本清洗正则规则。',
        ruleData,
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });
}

export async function importLocalFile(file: File): Promise<ImportResult> {
  const lower = file.name.toLowerCase();
  const baseName = stripExt(file.name);
  const now = Date.now();

  if (lower.endsWith('.png')) {
    const buf = await file.arrayBuffer();
    const decoded = decodePngCharacter(buf, baseName);
    const avatarBlob = { blob: new Blob([buf], { type: 'image/png' }), mimeType: 'image/png' };

    if (!decoded) {
      // Still allow importing a plain PNG portrait as a fresh character card
      return {
        kind: 'character',
        asset: {
          id: makeId('c'),
          type: 'character',
          name: baseName,
          tag: '角色卡 · PNG',
          bio: '已导入 PNG 头像，点击卡片可补充角色设定。',
          characterData: {
            spec: 'chara_card_v3',
            description: '',
            personality: '',
            scenario: '',
            first_mes: '',
            mes_example: '',
            system_prompt: '',
            post_history_instructions: '',
            creator_notes: '',
          },
          createdAt: now,
          updatedAt: now,
        },
        avatarBlob,
      };
    }

    const charId = makeId('c');
    let embeddedWorldbook: Asset | undefined;
    if (decoded.characterData.character_book?.entries.length) {
      const wb = decoded.characterData.character_book;
      embeddedWorldbook = {
        id: makeId('wb'),
        type: 'worldbook',
        name: `${decoded.name} · 内嵌世界书`,
        tag: `世界书 · ${wb.entries.length} 词条`,
        bio: `随角色卡「${decoded.name}」自动提取的 ${wb.entries.length} 条世界书词条。`,
        linkedCharId: charId,
        worldbookData: wb,
        createdAt: now + 1,
        updatedAt: now + 1,
      };
    }

    return {
      kind: 'character',
      asset: {
        id: charId,
        type: 'character',
        name: decoded.name,
        tag: decoded.spec === 'ccv3' ? '角色卡 · v3 PNG' : '角色卡 · v2 PNG',
        bio: decoded.bio,
        embeddedWorldbookId: embeddedWorldbook?.id,
        characterData: decoded.characterData,
        createdAt: now,
        updatedAt: now,
      },
      avatarBlob,
      embeddedWorldbook,
    };
  }

  if (lower.endsWith('.epub')) {
    const buf = await file.arrayBuffer();
    const parsed = parseEpubBuffer(buf, file.name);
    if (!parsed.chapters.length) {
      throw new Error('未能从 EPUB 中提取到正文内容');
    }
    return {
      kind: 'novel',
      title: parsed.title,
      genre: '导入小说',
      chapters: parsed.chapters,
      totalChars: parsed.totalChars,
    };
  }

  if (lower.endsWith('.zip')) {
    return { kind: 'echo-backup', file };
  }

  if (lower.endsWith('.json')) {
    const text = decodeTextBufferSmart(await file.arrayBuffer());
    const parsed = JSON.parse(text) as unknown;

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      if (obj.format === 'echo-full-backup-v1') {
        return { kind: 'echo-backup', file };
      }

      // Worldbook detection
      if (obj.entries && (typeof obj.entries === 'object' || Array.isArray(obj.entries))) {
        const wb = normalizeWorldbookData(obj);
        return {
          kind: 'worldbook',
          asset: {
            id: makeId('wb'),
            type: 'worldbook',
            name: String(obj.name || baseName),
            tag: `世界书 · ${wb.entries.length} 词条`,
            bio:
              wb.entries
                .slice(0, 3)
                .map((e) => e.comment || e.keys[0])
                .filter(Boolean)
                .join(' / ') || `包含 ${wb.entries.length} 条世界书词条。`,
            worldbookData: wb,
            createdAt: now,
            updatedAt: now,
          },
        };
      }

      // Regex rule detection
      if (typeof obj.findRegex === 'string' || typeof obj.regex === 'string') {
        return { kind: 'rules', assets: parseRegexRulesJson(obj, baseName) };
      }

      // Character Card V2/V3/V1 JSON detection
      if (
        obj.spec === 'chara_card_v2' ||
        obj.spec === 'chara_card_v3' ||
        (obj.data && typeof obj.data === 'object' && 'first_mes' in (obj.data as Record<string, unknown>)) ||
        'first_mes' in obj ||
        ('description' in obj && 'personality' in obj)
      ) {
        const norm = normalizeCharacterPayload(obj, baseName);
        const charId = makeId('c');
        let embeddedWorldbook: Asset | undefined;
        if (norm.characterData.character_book?.entries.length) {
          const wb = norm.characterData.character_book;
          embeddedWorldbook = {
            id: makeId('wb'),
            type: 'worldbook',
            name: `${norm.name} · 内嵌世界书`,
            tag: `世界书 · ${wb.entries.length} 词条`,
            bio: `随角色 JSON 自动提取的 ${wb.entries.length} 条词条。`,
            linkedCharId: charId,
            worldbookData: wb,
            createdAt: now + 1,
            updatedAt: now + 1,
          };
        }
        return {
          kind: 'character',
          asset: {
            id: charId,
            type: 'character',
            name: norm.name,
            tag: norm.characterData.spec === 'chara_card_v3' ? '角色卡 · v3 JSON' : '角色卡 · JSON',
            bio: norm.bio,
            embeddedWorldbookId: embeddedWorldbook?.id,
            characterData: norm.characterData,
            createdAt: now,
            updatedAt: now,
          },
          embeddedWorldbook,
        };
      }

      // Preset detection (SillyTavern OpenAI preset or generic JSON preset)
      return { kind: 'preset', asset: parsePresetJson(obj, baseName) };
    }

    if (Array.isArray(parsed) && parsed.length > 0) {
      const first = parsed[0] as Record<string, unknown>;
      if (first && typeof first === 'object' && ('findRegex' in first || 'regex' in first)) {
        return { kind: 'rules', assets: parseRegexRulesJson(parsed, baseName) };
      }
      if (first && typeof first === 'object' && ('key' in first || 'keys' in first)) {
        const wb = normalizeWorldbookData({ entries: parsed });
        return {
          kind: 'worldbook',
          asset: {
            id: makeId('wb'),
            type: 'worldbook',
            name: baseName,
            tag: `世界书 · ${wb.entries.length} 词条`,
            bio: `包含 ${wb.entries.length} 条世界书词条。`,
            worldbookData: wb,
            createdAt: now,
            updatedAt: now,
          },
        };
      }
    }

    throw new Error('未识别的 JSON 资产结构');
  }

  // TXT / MD novel import
  const text = decodeTextBufferSmart(await file.arrayBuffer());
  const chapters = splitNovelIntoChapters(text, baseName);
  return {
    kind: 'novel',
    title: baseName,
    genre: '导入小说',
    chapters,
    totalChars: text.length,
  };
}
