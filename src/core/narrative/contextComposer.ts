import type {
  Asset,
  Book,
  GlobalSettings,
  MemoryEntry,
  RegexRuleData,
  StoryNode,
  TavernMessage,
  WritingStyle,
} from '@/types/models';
import { getActiveVariant } from './storyTree';
import { estimateTokens, trimTextToTokens } from './tokenEstimator';
import { evaluateLorebooks } from '@/core/compat/lorebookEngine';
import { expandMacros, type MacroContext } from '@/core/compat/macroEngine';
import { applyRegexRules } from '@/core/compat/regexEngine';

import { DETAIL_LEVEL_OPTIONS } from '@/db/defaults';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type NarrativeTask =
  | { type: 'continue'; directorInstruction?: string; afterNodeId?: string | null; userAppended?: boolean }
  | { type: 'rewrite'; targetNodeId: string; instruction?: string }
  | { type: 'rewrite_turn'; firstNodeId: string; lastNodeId: string; originalTexts: string[]; instruction?: string }
  | { type: 'branch'; targetNodeId: string; instruction?: string }
  | { type: 'generate_choices' }
  | { type: 'suggest_instruction' }
  | {
      type: 'tavern_chat';
      character: Asset;
      tavernHistory: TavernMessage[];
      userMessage: string;
      quotedParagraph?: string;
    }
  | { type: 'tavern_compile'; character: Asset; tavernHistory: TavernMessage[] }
  | { type: 'auto_summary' }
  | {
      type: 'opening_candidates';
      title: string;
      genre: string;
      worldview?: string;
      characters: Asset[];
      style: WritingStyle;
    };

export interface ComposeInput {
  book?: Book;
  chapterTitle?: string;
  /** Trailing excerpt of the immediately preceding chapter for seamless cross-chapter memory */
  previousChapterExcerpt?: string;
  activePath: StoryNode[];
  mountedAssets: Asset[];
  memories: MemoryEntry[];
  style: WritingStyle;
  settings: GlobalSettings;
  task: NarrativeTask;
}

export interface ComposeResult {
  messages: ChatMessage[];
  macroCtx: MacroContext;
  outputRules: RegexRuleData[];
  triggeredLoreIds: string[];
  estimatedPromptTokens: number;
}

const ANTI_SLOP_DIRECTIVE =
  '去 AI 味规范：严禁套用“空气仿佛凝固”“嘴角勾起一抹不易察觉的弧度”“眼中闪过一丝”“心中涌起一股难以言喻”“仿佛时间静止”等陈词滥调；减少空洞副词与总结性抒情，优先用具体动作、器物细节、听觉与光影推进场景。';

export function composeNarrativePrompt(input: ComposeInput): ComposeResult {
  const {
    book,
    chapterTitle,
    previousChapterExcerpt,
    activePath,
    mountedAssets,
    memories,
    style,
    settings,
    task,
  } = input;
  const activePersona = settings.personas.find((p) => p.active) ?? settings.personas[0];

  const charAssets = mountedAssets.filter((a) => a.type === 'character');
  const worldbookAssets = mountedAssets.filter((a) => a.type === 'worldbook');
  const presetAssets = mountedAssets.filter((a) => a.type === 'preset');
  const ruleAssets = mountedAssets.filter((a) => a.type === 'rule');

  const allRules: RegexRuleData[] = ruleAssets
    .map((r) => r.ruleData)
    .filter((r): r is RegexRuleData => Boolean(r && !r.disabled));

  const primaryChar =
    task.type === 'tavern_chat' || task.type === 'tavern_compile'
      ? task.character
      : charAssets[0];

  const lastPathText = activePath.length
    ? getActiveVariant(activePath[activePath.length - 1])?.text ?? ''
    : '';

  const macroCtx: MacroContext = {
    user: activePersona?.name || '旅人',
    char: primaryChar?.name || '主角',
    persona: activePersona?.bio || '',
    lastMessage:
      task.type === 'tavern_chat' ? task.userMessage : lastPathText,
  };

  const macrosEnabled =
    settings.engine.macroCompat && (book ? book.tavernCompat.macros : true);

  const m = (text: string): string => {
    const expanded = expandMacros(text, macroCtx, macrosEnabled);
    return applyRegexRules(expanded, allRules, 'prompt_only', macroCtx);
  };

  // Special lightweight task: Wizard 3 Opening Candidates
  if (task.type === 'opening_candidates') {
    const charSummary = task.characters.length
      ? task.characters
          .map((c) => `- ${c.name}：${c.characterData?.description || c.bio}`)
          .join('\n')
      : '无指定角色，请自然引入主角视角。';
    const openingAdult = Boolean(settings.isAdult && (book ? book.adultMode !== false : task.style.adultOnly));
    const sys = [
      '你是出版级中文交互小说编剧，请为即将开启的新故事构思 3 个风格迥异、充满画面感与悬念钩子的开篇段落。',
      `写作预设（${task.style.name}）：${task.style.prompt}`,
      openingAdult
        ? '内容边界：用户已开启成年模式（18+），允许贴合题材设定的成人向张力、禁忌关系与细腻感官描写。'
        : '',
      settings.engine.antiSlop ? ANTI_SLOP_DIRECTIVE : '',
      '输出格式：严格输出一个 JSON 字符串数组，包含 3 段约 120–180 字的开篇正文，不要输出任何额外解释或 Markdown 代码块以外的文字。',
    ]
      .filter(Boolean)
      .join('\n\n');

    const userPrompt = [
      `书名：${task.title || '待定'}`,
      `题材：${task.genre}`,
      task.worldview ? `世界观设定：${task.worldview}` : '',
      `角色：\n${charSummary}`,
      '请生成 3 个不同的第一章开篇候选（JSON 字符串数组）。',
    ]
      .filter(Boolean)
      .join('\n');

    const messages: ChatMessage[] = [
      { role: 'system', content: m(sys) },
      { role: 'user', content: m(userPrompt) },
    ];
    return {
      messages,
      macroCtx,
      outputRules: allRules,
      triggeredLoreIds: [],
      estimatedPromptTokens: messages.reduce((s, x) => s + estimateTokens(x.content), 0),
    };
  }

  // Token Budget Allocation
  const totalBudget = Math.max(
    2048,
    settings.params.contextK * 1024 - settings.params.maxTokens
  );
  const sysBudget = Math.floor(totalBudget * 0.2);
  const charBudget = Math.floor(totalBudget * 0.22);
  const loreBudget = Math.floor(totalBudget * 0.15);
  const memBudget = Math.floor(totalBudget * 0.12);

  // Collect worldbooks (mounted worldbook assets + embedded character_books, deduplicated so auto-linked books don't inject twice)
  const mountedWorldbookIds = new Set(worldbookAssets.map((w) => w.id));
  const mountedLinkedCharIds = new Set(
    worldbookAssets.map((w) => w.linkedCharId).filter((id): id is string => Boolean(id))
  );
  const worldbooks = [
    ...worldbookAssets
      .map((w) => w.worldbookData)
      .filter((w): w is NonNullable<typeof w> => Boolean(w)),
    ...charAssets
      .filter(
        (c) =>
          !(c.embeddedWorldbookId && mountedWorldbookIds.has(c.embeddedWorldbookId)) &&
          !mountedLinkedCharIds.has(c.id)
      )
      .map((c) => c.characterData?.character_book)
      .filter((w): w is NonNullable<typeof w> => Boolean(w && w.entries.length > 0)),
  ];

  // Build scan corpus for Lorebook activation (including previous chapter tail when Chapter N just started)
  const recentParagraphTexts = activePath.map((n) => getActiveVariant(n)?.text ?? '');
  if (previousChapterExcerpt?.trim() && recentParagraphTexts.length < 4) {
    recentParagraphTexts.unshift(previousChapterExcerpt.trim());
  }
  if (task.type === 'continue' && task.directorInstruction) {
    recentParagraphTexts.push(task.directorInstruction);
  } else if (task.type === 'tavern_chat') {
    recentParagraphTexts.push(
      ...task.tavernHistory.slice(-4).map((x) => x.text),
      task.userMessage
    );
  }

  const loreResult = evaluateLorebooks({
    worldbooks,
    recentTexts: recentParagraphTexts,
    scanDepth: settings.engine.loreDepth,
    recursive: book ? book.tavernCompat.recursiveLore : true,
    tokenBudget: loreBudget,
  });

  // Effective 18+ state: requires Global Settings isAdult AND book.adultMode (defaults to true for legacy books when global isAdult is ON)
  const effectiveAdult = Boolean(settings.isAdult && (book ? book.adultMode !== false : true));
  const targetWordCount = Math.max(200, Math.min(3000, settings.engine.targetWordCount || 600));
  const detailMeta =
    DETAIL_LEVEL_OPTIONS.find((d) => d.id === settings.engine.detailLevel) ??
    DETAIL_LEVEL_OPTIONS[1];

  // Layer 1: System Core & Implicit Output Protocol & 18+ Boundary
  const presentNames = charAssets.map((c) => c.name);
  const protocolBlock =
    task.type === 'tavern_chat'
      ? `你正在「回声 · Echo」的时间锚点酒馆中扮演角色「${task.character.name}」，与用户「${macroCtx.user}」在当前剧情节点展开沉浸式对戏。严格保持角色性格与当前时间线记忆，不跳脱出戏，不替用户发言。`
      : task.type === 'auto_summary'
        ? '你是资深故事编辑，请从下方最新剧情中提炼 1-2 条最关键的剧情记忆线索（人物动机、关键物证、重要约定或转折），每条不超过 45 字，每行一条纯文本，不要序号前缀。'
        : task.type === 'generate_choices'
          ? '你是交互小说剧情策划。请根据下方最新剧情走向，构思 3 个风格迥异、画面具体、带动作或台词张力的下一步剧情选项（每项 18–40 字，不要解释、不要寒暄）。严格按格式输出：[[choices]]选项一|选项二|选项三[[/choices]]'
          : task.type === 'suggest_instruction'
            ? '你是资深交互小说导演助手。请紧贴当前场景、人物关系与未解伏笔，直接拟写一段具体、有画面感和情绪张力的“下一步续写指令 / 主角动作与台词”（约 35–85 字），可直接放入输入框用于推进剧情。只输出纯文本指令本身，不要加引号、前缀或解释。'
            : [
                '你是「回声 · Echo」的出版级交互小说主笔。请以干净、克制的出版小说正文形式推进故事，不输出任何元评论、标题或“好的/接下来”等助手口吻。',
                book?.genre ? `题材与设定标签：${book.genre}` : '',
                `篇幅与字数控制：本次生成正文总字数控制在约 ${targetWordCount} 字左右（可上下浮动 15%），自然成段并完整收束，切勿匆促草草结束。`,
                detailMeta.directive,
                presentNames.length
                  ? `剧场隐式结构协议：若某段为明确的角色台词对白，请在段首加上 [[speaker:角色名]]（例如 [[speaker:${presentNames[0]}]]「台词」）；纯旁白与动作描写段落无需任何标签。在场角色：${presentNames.join('、')}。`
                  : '纯旁白段落直接输出正文；明确角色对白可在段首标注 [[speaker:角色名]]。',
                task.type === 'continue' && settings.engine.autoChoices
                  ? '剧情选项协议：在正文全部结束后，另起一行严格输出 3 个具体生动、各具方向差异的后续剧情推进选项（每项 18–38 字，包含具体动作、试探或台词钩子，用 | 分隔），格式：[[choices]]选项一|选项二|选项三[[/choices]]。正文中不要出现选项菜单。'
                  : '',
                effectiveAdult
                  ? '内容边界：用户已确认成年模式（18+）且本书已开启成人向，在符合题材设定与角色逻辑的前提下，允许细腻的亲密情感、感官描写与成熟成人向张力展开。'
                  : '内容边界：保持健康克制的出版物尺度，避免露骨色情与极端暴力描写。',
              ]
                .filter(Boolean)
                .join('\n');

  // Layer 2: Active Built-in Writing Preset + Anti-Slop
  const styleBlock = [
    `【写作预设：${style.name}】${style.prompt}`,
    settings.engine.antiSlop ? ANTI_SLOP_DIRECTIVE : '',
  ]
    .filter(Boolean)
    .join('\n');

  // Layer 3: Mounted Presets (respecting promptOrder when present)
  const presetBeforeParts: string[] = [];
  const presetPostParts: string[] = [];
  for (const pre of presetAssets) {
    const pd = pre.presetData;
    if (!pd) continue;
    if (pd.prompts?.length) {
      const orderedPrompts = pd.promptOrder?.length
        ? pd.promptOrder
            .map((id) => pd.prompts!.find((p) => p.identifier === id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p && p.enabled && !p.marker && p.content.trim()))
        : pd.prompts.filter((p) => p.enabled && !p.marker && p.content.trim());
      for (const item of orderedPrompts) {
        presetBeforeParts.push(item.content.trim());
      }
    } else if (pd.systemPrompt?.trim()) {
      presetBeforeParts.push(pd.systemPrompt.trim());
    }
    if (pd.postHistoryInstructions?.trim()) {
      presetPostParts.push(pd.postHistoryInstructions.trim());
    }
  }

  // Layer 4: Lorebook before_char
  const loreBeforeBlock = loreResult.beforeChar.length
    ? `【世界设定与线索】\n${loreResult.beforeChar.map((e) => e.content.trim()).join('\n\n')}`
    : '';

  // Layer 5: Character Cards + User Persona
  const charParts: string[] = [];
  if (book?.worldview?.trim()) {
    charParts.push(`【本书世界观】\n${book.worldview.trim()}`);
  }
  for (const c of charAssets) {
    const cd = c.characterData;
    const lines = [`### 角色：${c.name}`];
    if (cd?.description) lines.push(`设定：${cd.description}`);
    else if (c.bio) lines.push(`设定：${c.bio}`);
    if (cd?.personality) lines.push(`性格：${cd.personality}`);
    if (cd?.scenario) lines.push(`情境：${cd.scenario}`);
    if (cd?.mes_example && task.type === 'tavern_chat') lines.push(`语感示例：\n${cd.mes_example}`);
    if (book?.tavernCompat.charNote && cd?.creator_notes) {
      lines.push(`角色笔记：${cd.creator_notes}`);
    }
    if (cd?.system_prompt) lines.push(`角色指令：${cd.system_prompt}`);
    if (cd?.post_history_instructions) presetPostParts.push(cd.post_history_instructions);
    charParts.push(lines.join('\n'));
  }
  if (activePersona) {
    charParts.push(`### 读者 / 用户人设：${activePersona.name}\n${activePersona.bio}`);
  }
  const charBlock = trimTextToTokens(charParts.join('\n\n'), charBudget);

  // Layer 6: Lorebook after_char
  const loreAfterBlock = loreResult.afterChar.length
    ? `【补充世界书】\n${loreResult.afterChar.map((e) => e.content.trim()).join('\n\n')}`
    : '';

  // Layer 7: Active Long-Term Memories
  const activeMemories = memories.filter((mem) => mem.active && mem.text.trim());
  const memoryBlock = activeMemories.length
    ? trimTextToTokens(
        `【长期故事记忆】\n${activeMemories.map((mem) => `- ${mem.text.trim()}`).join('\n')}`,
        memBudget
      )
    : '';

  const systemContent = [
    trimTextToTokens([protocolBlock, styleBlock, ...presetBeforeParts].filter(Boolean).join('\n\n'), sysBudget),
    loreBeforeBlock,
    charBlock,
    loreAfterBlock,
    memoryBlock,
  ]
    .filter(Boolean)
    .map(m)
    .join('\n\n');

  const messages: ChatMessage[] = [{ role: 'system', content: systemContent }];

  // Layer 8 & 9: Build Story Sliding Window + Exact Depth Injections (at_depth lore + Author's Note)
  const usedSoFar = estimateTokens(systemContent);
  const historyBudget = Math.max(800, totalBudget - usedSoFar - 380);

  // Determine which nodes serve as context depending on task
  let contextNodes = activePath;
  if (task.type === 'rewrite' || task.type === 'branch') {
    const idx = activePath.findIndex((n) => n.id === task.targetNodeId);
    if (idx >= 0) {
      contextNodes = activePath.slice(0, idx);
    }
  } else if (task.type === 'rewrite_turn') {
    const idx = activePath.findIndex((n) => n.id === task.firstNodeId);
    if (idx >= 0) {
      contextNodes = activePath.slice(0, idx);
    }
  } else if (task.type === 'continue' && task.afterNodeId) {
    const idx = activePath.findIndex((n) => n.id === task.afterNodeId);
    if (idx >= 0) {
      contextNodes = activePath.slice(0, idx + 1);
    }
  }

  // Take trailing paragraphs fitting within historyBudget
  const selectedParagraphs: string[] = [];
  let histTokens = 0;
  for (let i = contextNodes.length - 1; i >= 0; i--) {
    const v = getActiveVariant(contextNodes[i]);
    if (!v?.text) continue;
    const line = v.speaker ? `[[speaker:${v.speaker}]]${v.text}` : v.text;
    const cost = estimateTokens(line);
    if (selectedParagraphs.length > 0 && histTokens + cost > historyBudget) break;
    selectedParagraphs.unshift(line);
    histTokens += cost;
  }

  // Inject at_depth Lorebook entries & Author's Note at exact reverse depth
  const depthInjections = new Map<number, string[]>();
  for (const [d, entries] of loreResult.atDepth.entries()) {
    const arr = depthInjections.get(d) ?? [];
    for (const e of entries) arr.push(`[世界书线索] ${e.content.trim()}`);
    depthInjections.set(d, arr);
  }
  if (book?.authorsNote.enabled && book.authorsNote.text.trim()) {
    const d = Math.max(0, Math.round(book.authorsNote.depth));
    const arr = depthInjections.get(d) ?? [];
    arr.push(`[作者注释 / Author's Note] ${book.authorsNote.text.trim()}`);
    depthInjections.set(d, arr);
  }

  const renderStoryWithDepthNotes = (): string => {
    const out = [...selectedParagraphs];
    const sortedDepths = Array.from(depthInjections.keys()).sort((a, b) => b - a);
    for (const depth of sortedDepths) {
      const notes = depthInjections.get(depth);
      if (!notes?.length) continue;
      const noteBlock = `\n${notes.map(m).join('\n')}\n`;
      const insertIdx = Math.max(0, out.length - depth);
      out.splice(insertIdx, 0, noteBlock);
    }
    return out.join('\n\n');
  };

  // Layer 10: Task-Specific Message Assembly
  if (task.type === 'tavern_chat') {
    const storyContext = renderStoryWithDepthNotes();
    if (storyContext.trim()) {
      messages.push({
        role: 'system',
        content: m(
          `【当前时间锚点：${chapterTitle || '当前章节'} · 已发生正文】\n${trimTextToTokens(storyContext, Math.floor(historyBudget * 0.55))}`
        ),
      });
    }
    const recentChat = task.tavernHistory.slice(-14);
    for (const msg of recentChat) {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: m(msg.text),
      });
    }
    const cleanUserInput = applyRegexRules(task.userMessage, allRules, 'user_input', macroCtx);
    const quotePrefix = task.quotedParagraph
      ? `（引用当前正文片段：「${task.quotedParagraph.slice(0, 140)}」）\n`
      : '';
    messages.push({
      role: 'user',
      content: m(`${quotePrefix}${cleanUserInput}`),
    });
  } else if (task.type === 'tavern_compile') {
    const storyTail = selectedParagraphs.slice(-4).join('\n\n');
    const transcript = task.tavernHistory
      .slice(-16)
      .map((x) => `${x.role === 'user' ? macroCtx.user : task.character.name}：${x.text}`)
      .join('\n');
    messages.push({
      role: 'user',
      content: m(
        [
          storyTail ? `【主线前文衔接】\n${storyTail}` : '',
          `【酒馆对戏记录（角色：${task.character.name}）】\n${transcript}`,
          `请将上述酒馆对戏润色并融合为 1–3 段符合「${style.name}」文风的出版级小说正文，自然衔接前文。保留关键信息与对白张力，明确角色台词可在段首标注 [[speaker:角色名]]。`,
        ]
          .filter(Boolean)
          .join('\n\n')
      ),
    });
  } else if (task.type === 'auto_summary') {
    const recent = selectedParagraphs.slice(-6).join('\n\n');
    messages.push({
      role: 'user',
      content: m(`【最新正文片段】\n${recent}\n\n请提炼 1-2 条最关键的剧情长期记忆线索：`),
    });
  } else if (task.type === 'generate_choices') {
    const recent = selectedParagraphs.slice(-6).join('\n\n');
    const prevBlock = previousChapterExcerpt?.trim()
      ? `【上一章结尾衔接】\n${previousChapterExcerpt.trim()}\n\n`
      : '';
    messages.push({
      role: 'user',
      content: m(
        `${prevBlock}【当前最新剧情】\n${recent || '故事刚刚开始。'}\n\n请给出 3 个具体生动、各具方向差异的下一步剧情推进选项（每项 18–40 字，包含动作、试探或对白钩子），严格格式：[[choices]]选项一|选项二|选项三[[/choices]]`
      ),
    });
  } else if (task.type === 'suggest_instruction') {
    const recent = selectedParagraphs.slice(-6).join('\n\n');
    const prevBlock = previousChapterExcerpt?.trim()
      ? `【上一章结尾衔接】\n${previousChapterExcerpt.trim()}\n\n`
      : '';
    messages.push({
      role: 'user',
      content: m(
        `${prevBlock}【当前最新剧情】\n${recent || '故事刚刚开启。'}\n\n请直接拟写一段约 35–85 字的具体续写指令（可包含主角下一步动作、眼神试探、对白或情节转折方向），直接输出纯文本内容即可：`
      ),
    });
  } else if (task.type === 'rewrite_turn') {
    const beforeText = renderStoryWithDepthNotes();
    messages.push({
      role: 'user',
      content: m(
        [
          `【当前章节】${chapterTitle || '正文'}`,
          previousChapterExcerpt?.trim() ? `【上一章剧情衔接】\n${previousChapterExcerpt.trim()}` : '',
          beforeText ? `【前文】\n${beforeText}` : '',
          `【需要重新演绎的原片段】\n${task.originalTexts.join('\n\n')}`,
          `任务：承接前文，按「${style.name}」写作预设重新改写这一轮剧情片段（约 ${targetWordCount} 字），呈现不同的表达张力或细节切入点，不要重复前文。${task.instruction ? `补充要求：${task.instruction}` : ''}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      ),
    });
  } else if (task.type === 'rewrite') {
    const targetNode = activePath.find((n) => n.id === task.targetNodeId);
    const originalText = targetNode ? getActiveVariant(targetNode)?.text ?? '' : '';
    const beforeText = renderStoryWithDepthNotes();
    messages.push({
      role: 'user',
      content: m(
        [
          `【当前章节】${chapterTitle || '正文'}`,
          previousChapterExcerpt?.trim() ? `【上一章剧情衔接】\n${previousChapterExcerpt.trim()}` : '',
          beforeText ? `【前文】\n${beforeText}` : '',
          `【需要换种写法的原段落】\n${originalText}`,
          `任务：保持核心事件与人物一致，按「${style.name}」写作预设重新润色改写该段落（1 段即可，不要重复前文）。${task.instruction ? `补充要求：${task.instruction}` : ''}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      ),
    });
  } else if (task.type === 'branch') {
    const targetNode = activePath.find((n) => n.id === task.targetNodeId);
    const originalText = targetNode ? getActiveVariant(targetNode)?.text ?? '' : '';
    const beforeText = renderStoryWithDepthNotes();
    messages.push({
      role: 'user',
      content: m(
        [
          `【当前章节】${chapterTitle || '正文'}`,
          previousChapterExcerpt?.trim() ? `【上一章剧情衔接】\n${previousChapterExcerpt.trim()}` : '',
          beforeText ? `【分叉点前文】\n${beforeText}` : '',
          `【原时间线该段走向（请开辟截然不同的平行剧情分支）】\n${originalText}`,
          `任务：从分叉点前文自然承接，写出一条与原走向明显不同的平行分支剧情（约 ${targetWordCount} 字）。${task.instruction ? `导演指示：${task.instruction}` : ''}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      ),
    });
  } else {
    // Default: continue story
    const storyContext = renderStoryWithDepthNotes();
    const cleanDir = task.directorInstruction
      ? applyRegexRules(task.directorInstruction.trim(), allRules, 'user_input', macroCtx)
      : '';
    messages.push({
      role: 'user',
      content: m(
        [
          `【书名】《${book?.title || '未命名'}》 · ${chapterTitle || '第一章'}`,
          previousChapterExcerpt?.trim()
            ? `【上一章剧情衔接（前情回顾）】\n${previousChapterExcerpt.trim()}`
            : '',
          storyContext
            ? `【本章已有正文】\n${storyContext}`
            : previousChapterExcerpt?.trim()
              ? '【本章已有正文】本章刚刚开启，请无缝承接上一章末尾的剧情、人物状态与伏笔展开本章开篇。'
              : '【本章已有正文】暂无，请开启本章第一段。',
          cleanDir
            ? `【导演指令】${cleanDir}\n请紧承上文并落实上述导演指令，自然分段续写约 ${targetWordCount} 字小说正文。`
            : task.userAppended
              ? `读者/主角刚在文末给出了最新动作或对白，请紧承这段最新内容顺势展开后续剧情与角色反应（不要机械复述刚输入的句子），自然分段续写约 ${targetWordCount} 字小说正文。`
              : `请紧承上文，自然推进情节并分段续写约 ${targetWordCount} 字小说正文。`,
        ]
          .filter(Boolean)
          .join('\n\n')
      ),
    });
  }

  if (presetPostParts.length) {
    messages.push({
      role: 'system',
      content: m(presetPostParts.join('\n')),
    });
  }

  return {
    messages,
    macroCtx,
    outputRules: allRules,
    triggeredLoreIds: loreResult.matchedIds,
    estimatedPromptTokens: messages.reduce((s, x) => s + estimateTokens(x.content), 0),
  };
}
