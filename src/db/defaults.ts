import type {
  AppThemeId,
  Asset,
  GlobalSettings,
  ReadingThemeId,
  WritingStyle,
} from '@/types/models';

export interface ThemeMeta {
  id: AppThemeId;
  group: 'light' | 'dark';
  name: string;
  shortName: string;
  desc: string;
  swatch: string;
  themeColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'mist',
    group: 'light',
    name: '雾松 · Mist Pine',
    shortName: '雾松',
    desc: '雾青绿顶部渐变 + 极淡雾白',
    swatch: 'linear-gradient(135deg,#6E9188,#E1EBE8)',
    themeColor: '#6E9188',
  },
  {
    id: 'twilight',
    group: 'light',
    name: '暮蓝 · Twilight Blue',
    shortName: '暮蓝',
    desc: '静谧雾灰蓝渐变 + 浅蓝白',
    swatch: 'linear-gradient(135deg,#6B83A3,#E1E9F4)',
    themeColor: '#6B83A3',
  },
  {
    id: 'dew',
    group: 'light',
    name: '晨露 · Morning Dew',
    shortName: '晨露',
    desc: '淡暖青灰渐变 + 晨雾米白',
    swatch: 'linear-gradient(135deg,#869E99,#ECEEE9)',
    themeColor: '#869E99',
  },
  {
    id: 'void',
    group: 'dark',
    name: '深空 · Deep Void',
    shortName: '深空',
    desc: '午夜蓝黑渐变 + 冷银蓝暗玻璃',
    swatch: 'linear-gradient(135deg,#0B1324,#1B2C52)',
    themeColor: '#0B1324',
  },
  {
    id: 'inkpine',
    group: 'dark',
    name: '松烟 · Ink Pine',
    shortName: '松烟',
    desc: '雾松墨绿黑渐变 + 青瓷暗玻璃',
    swatch: 'linear-gradient(135deg,#0B1715,#1D3B35)',
    themeColor: '#0B1715',
  },
  {
    id: 'obsidian',
    group: 'dark',
    name: '黑曜 · Obsidian',
    shortName: '黑曜',
    desc: '极简曜石炭黑 + 暖灰银细边',
    swatch: 'linear-gradient(135deg,#121215,#2A2A32)',
    themeColor: '#121215',
  },
];

export interface ReadingThemeMeta {
  id: ReadingThemeId;
  name: string;
  desc: string;
  bg: string;
  ink: string;
}

export const READING_THEMES: ReadingThemeMeta[] = [
  { id: 'follow', name: '跟随应用主题', desc: '自动同步当前应用浅/深氛围', bg: '#E8EEEC', ink: '#18211F' },
  { id: 'paper', name: '宣纸暖白', desc: '温和米白纸感，长读不刺眼', bg: '#FAF7F0', ink: '#29241E' },
  { id: 'mistgray', name: '雾灰纸感', desc: '清润浅雾灰底，柔和舒缓', bg: '#EFF2F1', ink: '#1F2825' },
  { id: 'inknight', name: '墨夜护眼', desc: '低眩光深墨底，夜间沉浸', bg: '#121413', ink: '#E2E5E3' },
  { id: 'deepblue', name: '深海蓝夜', desc: '深邃静谧蓝夜，柔和护眼', bg: '#0D1524', ink: '#E1E9F6' },
];

export const DEFAULT_STYLES: WritingStyle[] = [
  {
    id: 'st-cinematic',
    name: '克制白描',
    desc: '镜头感强、留白克制，用动作与环境细节推进情绪。',
    sample: '秋雨在亥时骤然变急，檐角坠下的水线几乎连成一道灰白的帘子。',
    prompt: '采用电影白描笔法，重视感官细节与留白，用克制的动作与环境变化推进情绪，避免过度心理说教与总结句。',
    builtin: true,
  },
  {
    id: 'st-ink',
    name: '清冷古韵',
    desc: '古典雅致、疏朗清冷，贴合志怪、悬疑与江湖故事。',
    sample: '羊角灯影微摇，松烟墨香混着潮冷的夜雨，漫过半卷未干的账册。',
    prompt: '使用清冷克制的古风白话，句式错落有致，注重器物、光影与气候意象，忌浮夸网文辞藻。',
    builtin: true,
  },
  {
    id: 'st-realist',
    name: '细腻写实',
    desc: '贴近生活质感，对话自然鲜活，烟火气与心理层次兼备。',
    sample: '便利店的冷气吹得人后颈发凉，他把找零的硬币一枚枚压在发票上。',
    prompt: '贴近现代写实出版小说，注重自然流畅的对话节奏、日常器物触感与克制的心理层次。',
    builtin: true,
  },
  {
    id: 'st-uncanny',
    name: '冷峻怪谈',
    desc: '理性克制中藏着微恐异样感，适合都市规则与悬疑。',
    sample: '电子屏上的倒计时停在 00:01，可玻璃反光里多出了一个人的影子。',
    prompt: '以冷静客观的叙述语气描绘空间、时间与规则的微妙错位，制造克制却深入骨髓的悬疑张力。',
    builtin: true,
  },
  {
    id: 'st-poetic',
    name: '诗意留白',
    desc: '意象轻盈、意识流舒缓，适合文艺情感与梦境叙事。',
    sample: '雾气漫过防波堤时，旧钟楼的铜摆像一段被遗忘的呼吸停在半空。',
    prompt: '强化光影、声音与时间意象，语言柔和空灵，保留句末余韵与情感留白。',
    builtin: true,
  },
  {
    id: 'st-bright',
    name: '轻快明朗',
    desc: '节奏明快、对话机敏风趣，适合日常治愈与轻喜剧。',
    sample: '星期天的阳光刚斜过窗台，猫就已经把她的草稿本踩出了三个梅花印。',
    prompt: '保持轻快明朗的叙事节奏，对话生动机敏，善用温暖轻巧的生活细节烘托氛围。',
    builtin: true,
  },
];

export const WIZARD_GENRES = [
  { name: '古风悬疑', desc: '细雨孤驿、旧案微光', styleId: 'st-ink' },
  { name: '都市怪谈', desc: '深夜地铁、规则异象', styleId: 'st-uncanny' },
  { name: '文艺悬疑', desc: '海雾钟楼、慢热诗意', styleId: 'st-poetic' },
  { name: '日常治愈', desc: '晴朗午后、轻盈对话', styleId: 'st-bright' },
];

export function createDefaultGlobalSettings(): GlobalSettings {
  return {
    id: 'singleton',
    theme: 'mist',
    defaultReadingTheme: 'follow',
    fontSize: 16.5,
    isAdult: false,
    defaultTextApiId: null,
    defaultImageApiId: null,
    defaultStyleId: 'st-cinematic',
    params: {
      contextK: 32,
      maxTokens: 2048,
      temp: 0.78,
      topP: 0.92,
    },
    engine: {
      loreDepth: 4,
      autoSummary: true,
      foldCoT: true,
      antiSlop: true,
      macroCompat: true,
      autoChoices: true,
    },
    textApis: [],
    imageApis: [],
    personas: [
      {
        id: 'p-default',
        name: '旅人 · 拾光',
        bio: '安静的旁观与记录者，习惯在细节处追问真相。',
        active: true,
      },
    ],
    styles: DEFAULT_STYLES.map((s) => ({ ...s })),
  };
}

export function getThemeMeta(id: AppThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function getReadingThemeMeta(id: ReadingThemeId): ReadingThemeMeta {
  return READING_THEMES.find((t) => t.id === id) ?? READING_THEMES[0];
}

/**
 * Optional demo assets & story bundle — NOT loaded on first launch (empty shelf by default),
 * only inserted if the user explicitly clicks a demo button inside the Import sheet.
 */
export function buildDemoAsset(kind: 'character' | 'worldbook' | 'preset' | 'rule'): Asset {
  const now = Date.now();
  if (kind === 'character') {
    return {
      id: `c-demo-${now}`,
      type: 'character',
      name: '沈砚',
      tag: '角色卡 · v3 示例',
      bio: '寡言克制的旧案查访人，常携一把竹骨微裂的油纸伞，目光如审物证。',
      avatarPresetId: 'c-shenyan',
      characterData: {
        spec: 'chara_card_v3',
        description: '沈砚，二十八岁，前大理寺录事，现独自查访江南旧案。身形清瘦，常着青灰素袍，携一把竹骨微裂的油纸伞。',
        personality: '寡言、克制、敏锐，习惯从茶温、墨迹与微小的停顿里察觉破绽。',
        scenario: '秋雨连绵的亥时，独行投宿旧官道旁的孤驿。',
        first_mes: '雨势越来越密了。你刚才盯着柜台后的蓝皮账册看了许久，可是察觉了什么？',
        mes_example: '',
        system_prompt: '',
        post_history_instructions: '',
        creator_notes: '保持冷峻克制的语气，不轻易流露情绪。',
        appearancePrompt: 'young East Asian detective in muted slate-green traditional robe, holding weathered oiled-paper umbrella, rain mist, cinematic film lighting',
      },
      createdAt: now,
      updatedAt: now,
    };
  }
  if (kind === 'worldbook') {
    return {
      id: `wb-demo-${now}`,
      type: 'worldbook',
      name: '江南旧案风物志',
      tag: '世界书 · 3 词条',
      bio: '收录江南旧官道、亥时三刻落锁规矩与茶商失踪案线索。',
      worldbookData: {
        scanDepth: 4,
        tokenBudget: 1200,
        recursiveScanning: true,
        entries: [
          {
            id: `le-${now}-1`,
            keys: ['客栈', '官道', '落锁'],
            secondaryKeys: [],
            content: '旧官道三岔口的孤驿规矩是亥时三刻必定落锁，落锁后二楼西厢灯火不可靠近。',
            comment: '驿栈夜规',
            enabled: true,
            constant: false,
            selective: false,
            selectiveLogic: 'AND_ANY',
            useRegex: false,
            caseSensitive: false,
            order: 100,
            position: 'before_char',
            depth: 4,
            probability: 100,
            preventRecursion: false,
            excludeRecursion: false,
          },
          {
            id: `le-${now}-2`,
            keys: ['账册', '蓝皮账册', '朱砂'],
            secondaryKeys: [],
            content: '柜台后的蓝皮账册缺了九月十七那一页，页缝残留未干的新鲜朱砂印泥。',
            comment: '账册线索',
            enabled: true,
            constant: false,
            selective: false,
            selectiveLogic: 'AND_ANY',
            useRegex: false,
            caseSensitive: false,
            order: 90,
            position: 'after_char',
            depth: 4,
            probability: 100,
            preventRecursion: false,
            excludeRecursion: false,
          },
          {
            id: `le-${now}-3`,
            keys: ['茶商', '徽州', '字条'],
            secondaryKeys: [],
            content: '三日前失踪的徽州茶商周明远曾在茶盏下压过一张字条，只写着「亥时三刻，莫饮新茶」。',
            comment: '茶商线索',
            enabled: true,
            constant: false,
            selective: false,
            selectiveLogic: 'AND_ANY',
            useRegex: false,
            caseSensitive: false,
            order: 85,
            position: 'at_depth',
            depth: 2,
            probability: 100,
            preventRecursion: false,
            excludeRecursion: false,
          },
        ],
      },
      createdAt: now,
      updatedAt: now,
    };
  }
  if (kind === 'preset') {
    return {
      id: `pre-demo-${now}`,
      type: 'preset',
      name: '出版物去 AI 腔',
      tag: '写作预设',
      bio: '禁用高频套话与冗余副词，保持克制、流畅的文学出版物语感。',
      presetData: {
        systemPrompt: '避免使用“一丝”“嘴角勾起一抹”“空气仿佛凝固”“心中涌起一股难以言喻”等套话；善用具体的动作、声音与器物细节传达潜台词。',
        postHistoryInstructions: '严格承接上文时间与空间细节，直接输出小说正文段落，不要附加解释或标题。',
      },
      createdAt: now,
      updatedAt: now,
    };
  }
  return {
    id: `reg-demo-${now}`,
    type: 'rule',
    name: '直角引号自动规范',
    tag: '正则规则',
    bio: '将中英文双引号统一转换为出版物中文直角引号「」。',
    ruleData: {
      findRegex: '/[“"]([^”"\\n]+)[”"]/g',
      replaceString: '「$1」',
      trimStrings: [],
      placement: ['ai_output'],
      disabled: false,
    },
    createdAt: now,
    updatedAt: now,
  };
}
