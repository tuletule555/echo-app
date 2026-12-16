import type { LorebookEntry, WorldbookData } from '@/types/models';
import { estimateTokens } from '@/core/narrative/tokenEstimator';

export interface LorebookEvalOptions {
  worldbooks: WorldbookData[];
  recentTexts: string[];
  scanDepth: number;
  recursive: boolean;
  maxRecursionDepth?: number;
  tokenBudget?: number;
  rng?: () => number;
}

export interface LorebookEvalResult {
  beforeChar: LorebookEntry[];
  afterChar: LorebookEntry[];
  atDepth: Map<number, LorebookEntry[]>;
  matchedIds: string[];
  usedTokens: number;
}

function matchKey(haystack: string, key: string, useRegex: boolean, caseSensitive: boolean): boolean {
  if (!key) return false;
  const isRegexLiteral = key.startsWith('/') && key.lastIndexOf('/') > 0;
  if (useRegex || isRegexLiteral) {
    try {
      if (isRegexLiteral) {
        const lastSlash = key.lastIndexOf('/');
        const pat = key.slice(1, lastSlash);
        const flags = key.slice(lastSlash + 1);
        return new RegExp(pat, flags).test(haystack);
      }
      return new RegExp(key, caseSensitive ? '' : 'i').test(haystack);
    } catch {
      return false;
    }
  }
  if (caseSensitive) return haystack.includes(key);
  return haystack.toLowerCase().includes(key.toLowerCase());
}

function entryMatchesText(entry: LorebookEntry, haystack: string): boolean {
  if (!entry.keys.length) return false;
  const primaryMatched = entry.keys.some((k) =>
    matchKey(haystack, k, entry.useRegex, entry.caseSensitive)
  );
  if (!primaryMatched) return false;

  if (!entry.selective || !entry.secondaryKeys.length) return true;

  const secMatches = entry.secondaryKeys.map((k) =>
    matchKey(haystack, k, entry.useRegex, entry.caseSensitive)
  );

  switch (entry.selectiveLogic) {
    case 'AND_ANY':
      return secMatches.some(Boolean);
    case 'AND_ALL':
      return secMatches.every(Boolean);
    case 'NOT_ANY':
      return !secMatches.some(Boolean);
    case 'NOT_ALL':
      return !secMatches.every(Boolean);
    default:
      return true;
  }
}

/**
 * Evaluate mounted Worldbooks with constant entries, regex/keyword/selectiveLogic,
 * probability gating, cycle-safe recursive scanning, priority ordering, and token budget capping.
 */
export function evaluateLorebooks(options: LorebookEvalOptions): LorebookEvalResult {
  const rng = options.rng ?? Math.random;
  const maxRecursion = options.maxRecursionDepth ?? 3;

  const allEntries: LorebookEntry[] = [];
  let budget = options.tokenBudget ?? 2400;
  let effectiveDepth = options.scanDepth;

  for (const wb of options.worldbooks) {
    if (typeof wb.tokenBudget === 'number' && wb.tokenBudget > 0) {
      budget = Math.min(budget, wb.tokenBudget);
    }
    if (typeof wb.scanDepth === 'number' && wb.scanDepth > 0) {
      effectiveDepth = Math.max(effectiveDepth, wb.scanDepth);
    }
    for (const e of wb.entries) {
      if (e.enabled && e.content.trim()) {
        allEntries.push(e);
      }
    }
  }

  const baseHaystack = options.recentTexts
    .slice(-Math.max(1, effectiveDepth))
    .join('\n');

  const activated = new Map<string, LorebookEntry>();

  const tryActivate = (entry: LorebookEntry, haystack: string, isRecursiveStep: boolean): boolean => {
    if (activated.has(entry.id)) return false;
    if (isRecursiveStep && entry.excludeRecursion) return false;

    const matched = entry.constant || entryMatchesText(entry, haystack);
    if (!matched) return false;

    if (entry.probability < 100 && rng() * 100 > entry.probability) {
      return false;
    }
    activated.set(entry.id, entry);
    return true;
  };

  // Pass 0: constant + direct matches against recent story text
  const newlyTriggered: LorebookEntry[] = [];
  for (const entry of allEntries) {
    if (tryActivate(entry, baseHaystack, false)) {
      if (!entry.preventRecursion) newlyTriggered.push(entry);
    }
  }

  // Recursive passes (bounded & cycle-safe because `activated` is monotonic)
  if (options.recursive && newlyTriggered.length > 0) {
    let frontier = newlyTriggered;
    for (let step = 0; step < maxRecursion && frontier.length > 0; step++) {
      const recHaystack = frontier.map((e) => e.content).join('\n');
      const nextFrontier: LorebookEntry[] = [];
      for (const entry of allEntries) {
        if (tryActivate(entry, recHaystack, true)) {
          if (!entry.preventRecursion) nextFrontier.push(entry);
        }
      }
      frontier = nextFrontier;
    }
  }

  // Sort by priority order descending (constants first, then highest order)
  const ordered = Array.from(activated.values()).sort((a, b) => {
    if (a.constant !== b.constant) return a.constant ? -1 : 1;
    return b.order - a.order;
  });

  // Apply token budget
  const beforeChar: LorebookEntry[] = [];
  const afterChar: LorebookEntry[] = [];
  const atDepth = new Map<number, LorebookEntry[]>();
  const matchedIds: string[] = [];
  let usedTokens = 0;

  for (const entry of ordered) {
    const cost = estimateTokens(entry.content);
    if (!entry.constant && usedTokens + cost > budget) continue;
    usedTokens += cost;
    matchedIds.push(entry.id);

    if (entry.position === 'before_char') {
      beforeChar.push(entry);
    } else if (entry.position === 'at_depth') {
      const d = Math.max(0, Math.round(entry.depth));
      const arr = atDepth.get(d) ?? [];
      arr.push(entry);
      atDepth.set(d, arr);
    } else {
      afterChar.push(entry);
    }
  }

  return { beforeChar, afterChar, atDepth, matchedIds, usedTokens };
}
