export interface MacroContext {
  user: string;
  char: string;
  persona?: string;
  lastMessage?: string;
}

function rollDice(spec: string): string {
  const m = spec.trim().match(/^(\d+)d(\d+)(?:([+-])(\d+))?$/i);
  if (!m) return '1';
  const count = Math.min(20, Math.max(1, Number(m[1])));
  const sides = Math.min(1000, Math.max(2, Number(m[2])));
  const op = m[3];
  const mod = m[4] ? Number(m[4]) : 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  if (op === '+') total += mod;
  if (op === '-') total -= mod;
  return String(total);
}

/**
 * Expand SillyTavern-compatible macros:
 * {{user}}, {{char}}, {{persona}}, {{lastMessage}}, {{time}}, {{date}},
 * {{random:a,b,c}}, {{roll:NdM}}
 */
export function expandMacros(text: string, ctx: MacroContext, enabled = true): string {
  if (!enabled || !text || !text.includes('{{')) return text;

  const now = new Date();
  const timeStr = now.toTimeString().slice(0, 5);
  const dateStr = now.toISOString().slice(0, 10);

  return text
    .replace(/\{\{user\}\}/gi, ctx.user || '旅人')
    .replace(/\{\{char\}\}/gi, ctx.char || '主角')
    .replace(/\{\{persona\}\}/gi, ctx.persona || '')
    .replace(/\{\{lastMessage\}\}/gi, ctx.lastMessage || '')
    .replace(/\{\{time\}\}/gi, timeStr)
    .replace(/\{\{date\}\}/gi, dateStr)
    .replace(/\{\{random:([^}]+)\}\}/gi, (_, listStr: string) => {
      const items = listStr
        .split(/[,，|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!items.length) return '';
      return items[Math.floor(Math.random() * items.length)];
    })
    .replace(/\{\{roll:([^}]+)\}\}/gi, (_, dice: string) => rollDice(dice));
}
