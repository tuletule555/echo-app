import type { RegexPlacement, RegexRuleData } from '@/types/models';
import { expandMacros, type MacroContext } from './macroEngine';

export function compileUserRegex(pattern: string): RegExp | null {
  if (!pattern) return null;
  try {
    const slashMatch = pattern.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
    if (slashMatch) {
      const flags = slashMatch[2].includes('g') ? slashMatch[2] : `${slashMatch[2]}g`;
      return new RegExp(slashMatch[1], flags);
    }
    return new RegExp(pattern, 'g');
  } catch {
    return null;
  }
}

export function applyRegexRules(
  input: string,
  rules: RegexRuleData[],
  placement: RegexPlacement,
  macroCtx?: MacroContext
): string {
  if (!input || !rules.length) return input;
  let out = input;

  for (const rule of rules) {
    if (rule.disabled || !rule.findRegex) continue;
    if (!rule.placement.includes(placement)) continue;

    let patternStr = rule.findRegex;
    if (macroCtx && rule.substituteRegex && rule.substituteRegex !== 'none') {
      const expanded = expandMacros(patternStr, macroCtx, true);
      patternStr =
        rule.substituteRegex === 'escaped'
          ? expanded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          : expanded;
    }

    const re = compileUserRegex(patternStr);
    if (!re) continue;

    let replacement = rule.replaceString ?? '';
    if (macroCtx) {
      replacement = expandMacros(replacement, macroCtx, true);
    }

    try {
      out = out.replace(re, (...args) => {
        const match = String(args[0] ?? '');
        let replaced = replacement;
        if (replaced.includes('{{match}}')) {
          let trimmedMatch = match;
          for (const t of rule.trimStrings ?? []) {
            if (t) trimmedMatch = trimmedMatch.split(t).join('');
          }
          replaced = replaced.replace(/\{\{match\}\}/g, trimmedMatch);
        }
        // Standard $1..$9 capture group support
        replaced = replaced.replace(/\$(\d+)/g, (_, idxStr: string) => {
          const idx = Number(idxStr);
          return typeof args[idx] === 'string' ? args[idx] : '';
        });
        return replaced;
      });
    } catch {
      // Never crash output pipeline on pathological regex
    }
  }

  return out;
}

const THINK_BLOCK_RE = /<(think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi;
const UNCLOSED_THINK_RE = /<(think|thinking|thought|reasoning)\b[^>]*>[\s\S]*$/i;

export interface ThinkSplitResult {
  visible: string;
  thinking: string;
  inThinking: boolean;
}

/**
 * Streaming-safe `<think>...</think>` folding extractor.
 * Protects against partial opening tags like `<thi` arriving at chunk end so
 * internal chain-of-thought never flashes into novel prose.
 */
export function extractThinkingFromStream(raw: string, foldCoT = true): ThinkSplitResult {
  if (!foldCoT || !raw) {
    return { visible: raw, thinking: '', inThinking: false };
  }

  const thoughts: string[] = [];
  let visible = raw.replace(THINK_BLOCK_RE, (block) => {
    const inner = block
      .replace(/^<(?:think|thinking|thought|reasoning)\b[^>]*>/i, '')
      .replace(/<\/(?:think|thinking|thought|reasoning)>$/i, '')
      .trim();
    if (inner) thoughts.push(inner);
    return '';
  });

  let inThinking = false;
  const unclosed = visible.match(UNCLOSED_THINK_RE);
  if (unclosed) {
    inThinking = true;
    const inner = unclosed[0]
      .replace(/^<(?:think|thinking|thought|reasoning)\b[^>]*>/i, '')
      .trim();
    if (inner) thoughts.push(inner);
    visible = visible.slice(0, unclosed.index);
  } else {
    // Guard incomplete prefix of `<think>` / `<thinking>` at very tail of stream
    const tailMatch = visible.match(/<(?:t|th|thi|thin|think|thinki|thinkin|thinking|tho|thou|thoug|though|thought|r|re|rea|reas|reaso|reason|reasoni|reasonin|reasoning)?$/i);
    if (tailMatch && tailMatch[0].length > 0) {
      visible = visible.slice(0, tailMatch.index);
    }
  }

  return {
    visible: visible.replace(/^\s+/, ''),
    thinking: thoughts.join('\n\n'),
    inThinking,
  };
}
