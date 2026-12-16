import { inflateSync } from 'fflate';
import type { CharacterCardData, LorebookEntry, LorebookLogic, LorebookPosition, WorldbookData } from '@/types/models';
import { makeId } from '@/core/narrative/storyTree';

export interface DecodedPngCharacter {
  spec: 'ccv3' | 'chara';
  raw: Record<string, unknown>;
  name: string;
  bio: string;
  characterData: CharacterCardData;
}

function decodeBase64Utf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binStr = atob(cleaned);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function mapPosition(pos: unknown): LorebookPosition {
  if (pos === 0 || pos === 'before_char') return 'before_char';
  if (pos === 4 || pos === 'at_depth') return 'at_depth';
  return 'after_char';
}

function mapSelectiveLogic(val: unknown): LorebookLogic {
  if (val === 1 || val === 'NOT_ALL') return 'NOT_ALL';
  if (val === 2 || val === 'NOT_ANY') return 'NOT_ANY';
  if (val === 3 || val === 'AND_ALL') return 'AND_ALL';
  return 'AND_ANY';
}

export function normalizeWorldbookData(raw: unknown): WorldbookData {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawEntries = obj.entries;
  const list: Record<string, unknown>[] = Array.isArray(rawEntries)
    ? (rawEntries as Record<string, unknown>[])
    : rawEntries && typeof rawEntries === 'object'
      ? Object.values(rawEntries as Record<string, Record<string, unknown>>)
      : Array.isArray(raw)
        ? (raw as Record<string, unknown>[])
        : [];

  const entries: LorebookEntry[] = list
    .filter((e) => e && typeof e === 'object')
    .map((e, idx) => {
      const primary = Array.isArray(e.keys)
        ? e.keys
        : Array.isArray(e.key)
          ? e.key
          : typeof e.key === 'string'
            ? e.key.split(',')
            : [];
      const secondary = Array.isArray(e.secondary_keys)
        ? e.secondary_keys
        : Array.isArray(e.keysecondary)
          ? e.keysecondary
          : [];

      const ext = (e.extensions && typeof e.extensions === 'object'
        ? e.extensions
        : {}) as Record<string, unknown>;

      const rawPos = e.position ?? ext.position;
      const depth = Number(e.depth ?? ext.depth ?? 4);
      const probability = Number(e.probability ?? ext.probability ?? 100);
      const order = Number(e.insertion_order ?? e.order ?? 100 - idx);
      const enabled =
        typeof e.enabled === 'boolean'
          ? e.enabled
          : typeof e.disable === 'boolean'
            ? !e.disable
            : true;

      return {
        id: String(e.id ?? e.uid ?? makeId('le')),
        keys: primary.map((k) => String(k).trim()).filter(Boolean),
        secondaryKeys: secondary.map((k) => String(k).trim()).filter(Boolean),
        content: String(e.content ?? ''),
        comment: e.comment ? String(e.comment) : e.name ? String(e.name) : undefined,
        enabled,
        constant: Boolean(e.constant),
        selective: e.selective !== undefined ? Boolean(e.selective) : secondary.length > 0,
        selectiveLogic: mapSelectiveLogic(e.selectiveLogic ?? ext.selectiveLogic),
        useRegex: Boolean(e.use_regex ?? ext.use_regex ?? false),
        caseSensitive: Boolean(e.case_sensitive ?? ext.case_sensitive ?? false),
        order: Number.isFinite(order) ? order : 100,
        position: mapPosition(rawPos),
        depth: Number.isFinite(depth) ? depth : 4,
        probability: Number.isFinite(probability) ? probability : 100,
        preventRecursion: Boolean(e.prevent_recursion ?? ext.prevent_recursion ?? false),
        excludeRecursion: Boolean(e.exclude_recursion ?? ext.exclude_recursion ?? false),
      };
    });

  return {
    scanDepth: typeof obj.scan_depth === 'number' ? obj.scan_depth : undefined,
    tokenBudget: typeof obj.token_budget === 'number' ? obj.token_budget : undefined,
    recursiveScanning:
      typeof obj.recursive_scanning === 'boolean' ? obj.recursive_scanning : undefined,
    entries,
  };
}

export function normalizeCharacterPayload(raw: Record<string, unknown>, fallbackName = '未命名角色'): {
  name: string;
  bio: string;
  characterData: CharacterCardData;
} {
  const data = (raw.data && typeof raw.data === 'object' ? raw.data : raw) as Record<string, unknown>;
  const name = String(data.name || raw.name || fallbackName).trim();
  const description = String(data.description ?? '');
  const personality = String(data.personality ?? '');
  const scenario = String(data.scenario ?? '');
  const first_mes = String(data.first_mes ?? '');
  const mes_example = String(data.mes_example ?? '');
  const system_prompt = String(data.system_prompt ?? '');
  const post_history_instructions = String(data.post_history_instructions ?? '');
  const creator_notes = String(data.creator_notes ?? data.creatorcomment ?? '');
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : undefined;
  const alternate_greetings = Array.isArray(data.alternate_greetings)
    ? data.alternate_greetings.map(String)
    : undefined;
  const character_book =
    data.character_book && typeof data.character_book === 'object'
      ? normalizeWorldbookData(data.character_book)
      : undefined;

  const bioSource = description || personality || creator_notes || scenario || '已导入角色卡。';
  const bio = bioSource.replace(/\s+/g, ' ').trim().slice(0, 120);

  return {
    name,
    bio,
    characterData: {
      spec: raw.spec ? String(raw.spec) : 'chara_card_v2',
      description,
      personality,
      scenario,
      first_mes,
      mes_example,
      system_prompt,
      post_history_instructions,
      creator_notes,
      tags,
      alternate_greetings,
      character_book,
      extensions:
        data.extensions && typeof data.extensions === 'object'
          ? (data.extensions as Record<string, unknown>)
          : undefined,
    },
  };
}

/**
 * Binary PNG chunk scanner supporting tEXt, zTXt (zlib compressed), and iTXt
 * for both `ccv3` (Chara Card V3) and `chara` (V2). Prefers `ccv3` when both exist.
 */
export function decodePngCharacter(buffer: ArrayBuffer, fallbackName = '未命名角色'): DecodedPngCharacter | null {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 8) return null;
    // PNG magic signature: 89 50 4E 47 0D 0A 1A 0A
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) {
      return null;
    }

    const latin1 = new TextDecoder('latin1');
    const utf8 = new TextDecoder('utf-8');
    const candidates: Partial<Record<'ccv3' | 'chara', string>> = {};

    let offset = 8;
    while (offset + 8 <= view.byteLength) {
      const length = view.getUint32(offset);
      const type = String.fromCharCode(
        view.getUint8(offset + 4),
        view.getUint8(offset + 5),
        view.getUint8(offset + 6),
        view.getUint8(offset + 7)
      );

      if (offset + 12 + length > view.byteLength) break;
      const chunkBytes = new Uint8Array(buffer, offset + 8, length);

      if (type === 'tEXt') {
        const nul = chunkBytes.indexOf(0);
        if (nul > 0) {
          const kw = latin1.decode(chunkBytes.subarray(0, nul)).toLowerCase();
          if (kw === 'chara' || kw === 'ccv3') {
            candidates[kw] = latin1.decode(chunkBytes.subarray(nul + 1));
          }
        }
      } else if (type === 'zTXt') {
        const nul = chunkBytes.indexOf(0);
        if (nul > 0 && nul + 2 < chunkBytes.length) {
          const kw = latin1.decode(chunkBytes.subarray(0, nul)).toLowerCase();
          const compressionMethod = chunkBytes[nul + 1];
          if ((kw === 'chara' || kw === 'ccv3') && compressionMethod === 0) {
            const inflated = inflateSync(chunkBytes.subarray(nul + 2));
            candidates[kw] = utf8.decode(inflated);
          }
        }
      } else if (type === 'iTXt') {
        const nul1 = chunkBytes.indexOf(0);
        if (nul1 > 0 && nul1 + 3 < chunkBytes.length) {
          const kw = latin1.decode(chunkBytes.subarray(0, nul1)).toLowerCase();
          if (kw === 'chara' || kw === 'ccv3') {
            const compFlag = chunkBytes[nul1 + 1];
            const compMethod = chunkBytes[nul1 + 2];
            // skip language tag (null-terminated) and translated keyword (null-terminated)
            const nul2 = chunkBytes.indexOf(0, nul1 + 3);
            const nul3 = nul2 >= 0 ? chunkBytes.indexOf(0, nul2 + 1) : -1;
            if (nul3 >= 0) {
              const payload = chunkBytes.subarray(nul3 + 1);
              if (compFlag === 1 && compMethod === 0) {
                candidates[kw] = utf8.decode(inflateSync(payload));
              } else {
                candidates[kw] = utf8.decode(payload);
              }
            }
          }
        }
      }

      if (type === 'IEND') break;
      offset += 12 + length;
    }

    const chosenSpec: 'ccv3' | 'chara' | null = candidates.ccv3
      ? 'ccv3'
      : candidates.chara
        ? 'chara'
        : null;
    if (!chosenSpec) return null;

    const rawStr = candidates[chosenSpec]!;
    let jsonStr = rawStr.trim();
    if (!jsonStr.startsWith('{')) {
      jsonStr = decodeBase64Utf8(jsonStr);
    }
    const raw = JSON.parse(jsonStr) as Record<string, unknown>;
    const normalized = normalizeCharacterPayload(raw, fallbackName);
    return {
      spec: chosenSpec,
      raw,
      ...normalized,
    };
  } catch {
    return null;
  }
}
