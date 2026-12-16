import type { Asset, StoryNode, TheaterBeat } from '@/types/models';
import { getActiveVariant } from './storyTree';

export interface ParsedParagraph {
  text: string;
  speaker: string | null;
  charId: string | null;
  mood?: string;
}

const SPEAKER_TAG_RE = /^\s*\[\[\s*(?:speaker|说话人)\s*[:：]\s*([^\]|]+?)(?:\s*\|\s*(?:mood|情绪)\s*[:：]\s*([^\]]+?))?\s*\]\]\s*/i;
const MOOD_TAG_RE = /\[\[\s*(?:mood|情绪)\s*[:：]\s*([^\]]+?)\s*\]\]\s*/gi;
const ANY_IMPLICIT_TAG_RE = /\[\[\s*(?:speaker|说话人|mood|情绪)\s*[:：][^\]]*\]\]\s*/gi;
const PARTIAL_TAIL_TAG_RE = /\[\[[^\]]*$/;

/**
 * Strip implicit `[[speaker:xxx]]` / `[[mood:xxx]]` protocol tags in real time during SSE streaming
 * so raw metadata tags never flash into the novel prose UI.
 */
export function stripImplicitTagsForDisplay(text: string): string {
  if (!text) return '';
  return text
    .replace(ANY_IMPLICIT_TAG_RE, '')
    .replace(PARTIAL_TAIL_TAG_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimStart();
}

export function matchCharacterByName(
  speakerName: string | null,
  characters: Asset[]
): { speaker: string | null; charId: string | null } {
  if (!speakerName) return { speaker: null, charId: null };
  const clean = speakerName.trim();
  if (!clean || /^(旁白|narration|narrator|none|null)$/i.test(clean)) {
    return { speaker: null, charId: null };
  }
  const exact = characters.find((c) => c.type === 'character' && c.name === clean);
  if (exact) return { speaker: exact.name, charId: exact.id };
  const partial = characters.find(
    (c) => c.type === 'character' && (clean.includes(c.name) || c.name.includes(clean))
  );
  if (partial) return { speaker: partial.name, charId: partial.id };
  return { speaker: clean, charId: null };
}

function inferSpeakerHeuristically(
  paragraph: string,
  characters: Asset[]
): { speaker: string | null; charId: string | null; cleanedText: string } {
  // Pattern 1: Explicit "角色名：「...」" or "**角色名**：「...」"
  const prefixMatch = paragraph.match(/^(?:\*\*)?([^\s：:「“"（(]{1,12})(?:\*\*)?[：:]\s*([「“"][\s\S]+)$/);
  if (prefixMatch) {
    const matched = matchCharacterByName(prefixMatch[1], characters);
    if (matched.charId) {
      return { speaker: matched.speaker, charId: matched.charId, cleanedText: prefixMatch[2].trim() };
    }
  }

  // Pattern 2: Short dialogue-only line where a single mounted character is explicitly mentioned nearby
  // Keep pure narration as speaker=null unless a dialogue quote clearly dominates the line.
  const startsWithQuote = /^[「“"]/.test(paragraph);
  if (!startsWithQuote && /[「“"][^」”"]+[」”"]/.test(paragraph)) {
    const charList = characters.filter((c) => c.type === 'character');
    const mentioned = charList.filter((c) => {
      const idx = paragraph.indexOf(c.name);
      const quoteIdx = paragraph.search(/[「“"]/);
      return idx >= 0 && quoteIdx > idx && quoteIdx - idx < 28;
    });
    if (mentioned.length === 1) {
      return { speaker: mentioned[0].name, charId: mentioned[0].id, cleanedText: paragraph };
    }
  }

  return { speaker: null, charId: null, cleanedText: paragraph };
}

/**
 * Parse a finalized model output into one or more StoryTree paragraphs
 * with clean prose text, speaker, matched charId, and mood.
 */
export function parseMultiParagraphOutput(
  rawText: string,
  characters: Asset[]
): ParsedParagraph[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  // If the model separated lines with single newline and speaker tags, split per line too
  const expanded: string[] = [];
  for (const block of blocks) {
    if (block.includes('\n[[') || block.includes('\n「')) {
      for (const line of block.split('\n')) {
        const t = line.trim();
        if (t) expanded.push(t);
      }
    } else {
      expanded.push(block);
    }
  }

  return expanded.map((block) => {
    let text = block;
    let speaker: string | null = null;
    let charId: string | null = null;
    let mood: string | undefined;

    const tagMatch = text.match(SPEAKER_TAG_RE);
    if (tagMatch) {
      const matched = matchCharacterByName(tagMatch[1], characters);
      speaker = matched.speaker;
      charId = matched.charId;
      if (tagMatch[2]) mood = tagMatch[2].trim();
      text = text.slice(tagMatch[0].length).trim();
    }

    text = text
      .replace(MOOD_TAG_RE, (_, m: string) => {
        if (!mood) mood = m.trim();
        return '';
      })
      .replace(ANY_IMPLICIT_TAG_RE, '')
      .trim();

    if (!speaker) {
      const inferred = inferSpeakerHeuristically(text, characters);
      speaker = inferred.speaker;
      charId = inferred.charId;
      text = inferred.cleanedText;
    }

    return { text, speaker, charId, mood };
  }).filter((p) => p.text.length > 0);
}

/**
 * Flatten the active chapter StoryTree path into Theater Mode beats.
 * Every node renders identically in Theater; imported long paragraphs with
 * embedded dialogue also inherit inferred speaker attribution cleanly.
 */
export function nodesToTheaterBeats(
  activePath: StoryNode[],
  characters: Asset[]
): TheaterBeat[] {
  const beats: TheaterBeat[] = [];
  for (const node of activePath) {
    const v = getActiveVariant(node);
    if (!v || !v.text.trim()) continue;

    let speaker = v.speaker;
    let charId = v.charId;

    if (!speaker) {
      const inferred = inferSpeakerHeuristically(v.text, characters);
      speaker = inferred.speaker;
      charId = inferred.charId;
    } else if (!charId) {
      const matched = matchCharacterByName(speaker, characters);
      charId = matched.charId;
    }

    beats.push({
      id: `${node.id}:${v.id}`,
      nodeId: node.id,
      variantIdx: node.activeVariantIdx,
      text: v.text,
      speaker,
      charId,
      mood: v.mood,
    });
  }
  return beats;
}
