import type { Asset, StoryNode, TheaterBeat } from '@/types/models';
import { getActiveVariant } from './storyTree';

export interface ParsedParagraph {
  text: string;
  speaker: string | null;
  charId: string | null;
  mood?: string;
}

const SPEAKER_TAG_RE =
  /^\s*\[\[\s*(?:speaker|说话人)\s*[:：]\s*([^\]|]+?)(?:\s*\|\s*(?:mood|情绪)\s*[:：]\s*([^\]]+?))?\s*\]\]\s*/i;
const MOOD_TAG_RE = /\[\[\s*(?:mood|情绪)\s*[:：]\s*([^\]]+?)\s*\]\]\s*/gi;
const ANY_IMPLICIT_TAG_RE = /\[\[\s*(?:speaker|说话人|mood|情绪)\s*[:：][^\]]*\]\]\s*/gi;
const CHOICES_BLOCK_RE = /\s*\[\[\s*choices\s*\]\]([\s\S]*?)(?:\[\[\s*\/\s*choices\s*\]\]|$)/i;
const PARTIAL_TAIL_TAG_RE = /\s*\[\[[^\]]*$/;

/**
 * Strip implicit `[[speaker:xxx]]`, `[[mood:xxx]]`, and `[[choices]]...[[/choices]]`
 * protocol tags in real time during SSE streaming so raw metadata tags never flash into prose.
 */
export function stripImplicitTagsForDisplay(text: string): string {
  if (!text) return '';
  return text
    .replace(CHOICES_BLOCK_RE, '')
    .replace(ANY_IMPLICIT_TAG_RE, '')
    .replace(PARTIAL_TAIL_TAG_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimStart();
}

/**
 * Extract 3 plot choices from an implicit `[[choices]]A|B|C[[/choices]]` footer
 * and return the clean remaining prose.
 */
export function extractChoicesFromOutput(rawText: string): {
  prose: string;
  choices: string[];
} {
  if (!rawText) return { prose: '', choices: [] };
  const match = rawText.match(CHOICES_BLOCK_RE);
  if (!match) return { prose: rawText, choices: [] };

  const rawChoices = (match[1] || '').trim();
  const prose = rawText.replace(CHOICES_BLOCK_RE, '').trim();

  let parts: string[] = [];
  if (rawChoices.includes('|') || rawChoices.includes('｜')) {
    parts = rawChoices.split(/[|｜]/);
  } else {
    parts = rawChoices.split('\n');
  }

  const choices = parts
    .map((s) =>
      s
        .replace(/^\s*(?:[-*•]|(?:\d+[.、)）]))\s*/, '')
        .replace(/^["'「『]|["'」』]$/g, '')
        .trim()
    )
    .filter((s) => s.length >= 2)
    .slice(0, 3);

  return { prose, choices };
}

/**
 * Parse a dedicated on-demand choices response (supports `[[choices]]`, JSON array, or numbered list).
 */
export function parseStandaloneChoices(rawText: string): string[] {
  const fromTag = extractChoicesFromOutput(rawText);
  if (fromTag.choices.length > 0) return fromTag.choices;

  const trimmed = rawText.trim();
  const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const arr = JSON.parse(jsonMatch[0]) as unknown[];
      const valid = arr
        .filter((x): x is string => typeof x === 'string' && x.trim().length >= 2)
        .map((x) => x.trim())
        .slice(0, 3);
      if (valid.length) return valid;
    } catch {
      // fall through
    }
  }

  return trimmed
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|(?:\d+[.、)）]))\s*/, '')
        .replace(/^["'「『]|["'」』]$/g, '')
        .trim()
    )
    .filter((s) => s.length >= 3 && s.length <= 60)
    .slice(0, 3);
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
  const prefixMatch = paragraph.match(
    /^(?:\*\*)?([^\s：:「“"（(]{1,12})(?:\*\*)?[：:]\s*([「“"][\s\S]+)$/
  );
  if (prefixMatch) {
    const matched = matchCharacterByName(prefixMatch[1], characters);
    if (matched.charId) {
      return {
        speaker: matched.speaker,
        charId: matched.charId,
        cleanedText: prefixMatch[2].trim(),
      };
    }
  }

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
  const withoutChoices = rawText.replace(CHOICES_BLOCK_RE, '');
  const normalized = withoutChoices.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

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

  return expanded
    .map((block) => {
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
    })
    .filter((p) => p.text.length > 0);
}

/**
 * Split a long paragraph along natural sentence endings so every Theater Mode
 * frame fits completely inside the tall glass dialogue box with zero scrollbars.
 */
export function paginateTextForTheater(text: string, maxChars = 155): string[] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^。！？.!?\n]+[。！？.!?」”"’\u201d]*|\n+/g) ?? [clean];
  const pages: string[] = [];
  let buf = '';

  for (const seg of sentences) {
    const s = seg.trim();
    if (!s) continue;
    if (buf && buf.length + s.length > maxChars) {
      pages.push(buf.trim());
      buf = s;
    } else {
      buf += s;
    }
  }
  if (buf.trim()) pages.push(buf.trim());

  // Hard wrap any mega-sentence lacking punctuation
  const finalPages: string[] = [];
  for (const p of pages) {
    if (p.length <= maxChars + 25) {
      finalPages.push(p);
    } else {
      for (let i = 0; i < p.length; i += maxChars) {
        finalPages.push(p.slice(i, i + maxChars));
      }
    }
  }
  return finalPages.length ? finalPages : [clean];
}

/**
 * Flatten the active chapter StoryTree path into paginated Theater Mode beats
 * (zero scrollbars, natural VN pacing).
 */
export function nodesToTheaterBeats(
  activePath: StoryNode[],
  characters: Asset[],
  maxCharsPerBeat = 155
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

    const pages = paginateTextForTheater(v.text, speaker ? Math.min(130, maxCharsPerBeat) : maxCharsPerBeat);
    pages.forEach((pageText, pIdx) => {
      beats.push({
        id: `${node.id}:${v.id}:${pIdx}`,
        nodeId: node.id,
        variantIdx: node.activeVariantIdx,
        text: pageText,
        speaker,
        charId,
        mood: v.mood,
      });
    });
  }
  return beats;
}
