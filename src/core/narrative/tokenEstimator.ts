/**
 * Hybrid CJK + Latin token estimator (fast, zero-dependency, accurate within ~10%).
 * CJK characters average ~1.5 chars per token (~0.67 token/char); Latin averages ~4 chars/token.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x30ff) ||
      (code >= 0xff00 && code <= 0xffef) ||
      (code >= 0xac00 && code <= 0xd7af)
    ) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.ceil(cjk * 0.72 + other / 3.8);
}

export function trimTextToTokens(text: string, maxTokens: number): string {
  if (maxTokens <= 0 || !text) return '';
  if (estimateTokens(text) <= maxTokens) return text;
  const ratio = maxTokens / Math.max(1, estimateTokens(text));
  const cutLen = Math.max(20, Math.floor(text.length * ratio * 0.94));
  return `${text.slice(0, cutLen).trimEnd()}…`;
}
