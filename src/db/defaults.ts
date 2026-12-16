import type {
  AppThemeId,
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

/**
 * Built-in detailed Writing Presets (unified replacement for the old "文风" concept).
 * Adult-only presets (`adultOnly: true`) are strictly hidden unless Global Settings `isAdult` is enabled.
 */
export const DEFAULT_STYLES: WritingStyle[] = [
  // --- General Refined Writing Presets ---
  {
    id: 'st-cinematic',
    name: '电影白描',
    desc: '镜头调度感强、动作与景物留白，绝不心理说教。',
    sample: '秋雨在亥时骤然变急，檐角坠下的水线几乎连成一道灰白的帘子。',
    prompt:
      '采用电影白描与冷峻镜头语言：严格通过眼神移转、手部小动作、环境光影与声响变化推进情绪；禁止总结性抒情和心理说教，留白克制，句式干净有力。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-ink',
    name: '清冷古韵',
    desc: '疏朗雅致、古风白话，重器物气候与宿命感。',
    sample: '羊角灯影微摇，松烟墨香混着潮冷的夜雨，漫过半卷未干的账册。',
    prompt:
      '使用清冷雅致的古典白话：句式长短错落，讲究器物名物、茶烟灯影与时令意象；对白含蓄有锋芒，杜绝廉价古偶堆砌词藻。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-realist',
    name: '细腻写实',
    desc: '现代出版小说质感，烟火气、对话自然鲜活。',
    sample: '便利店的冷气吹得人后颈发凉，他把找零的硬币一枚枚压在发票上。',
    prompt:
      '贴近现代严肃写实出版小说：注重真实生活肌理、日常器物触感与自然流畅的口语对白节奏，人物微表情和潜台词细腻克制。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-tension',
    name: '慢热拉扯',
    desc: '眼神交锋、克制试探、情感暗涌与极限推拉。',
    sample: '指尖擦过杯壁的瞬间两人都没躲，空气里只剩冰块撞击玻璃的轻响。',
    prompt:
      '专注人物间的情感拉扯与暧昧张力：放慢关键交互的呼吸节拍，细写距离逼近、视线停顿、口是心非的试探与欲言又止的克制，把张力拉满而不急于挑破。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-uncanny',
    name: '冷峻怪谈',
    desc: '理性笔触暗藏规则错位与细思极恐的异样感。',
    sample: '电子屏上的倒计时停在 00:01，可玻璃反光里多出了一个人的影子。',
    prompt:
      '以冷静、近乎纪实的客观语气描绘空间、时间与规则的细微违和；越是平静的叙述越凸显诡异，避免廉价一惊一乍，用逻辑裂痕制造寒意。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-poetic',
    name: '湿冷意识流',
    desc: '绵密感官与心理暗涌，诗意空灵而具穿透力。',
    sample: '雾气漫过防波堤时，旧钟楼的铜摆像一段被遗忘的呼吸停在半空。',
    prompt:
      '强化光影、湿度、气味与听觉通感，允许意识与记忆碎片自然交叠；语言细腻沉静，注重句末余韵与情感回声。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-gothic',
    name: '华丽暗黑哥特',
    desc: '浓墨重彩西幻/暗黑美学，繁复意象与宿命张力。',
    sample: '彩绘玻璃滤下暗红的暮光，银烛泪沿着青铜烛台缓缓凝成冰冷的荆棘。',
    prompt:
      '采用华丽而阴郁的哥特式笔调：善于铺陈建筑穹顶、丝绒、金属、血色与阴影意象，语言富于戏剧冲突与古典仪式感，呈现颓美与宿命感。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-sharp',
    name: '锋利高智博弈',
    desc: '快节奏交锋、台词带刺、智斗权谋信息密度高。',
    sample: '「你藏起第三页的动作很稳，可惜忘了擦掉袖口沾着的印泥。」',
    prompt:
      '以高信息密度推进情节：对话简练犀利、字字带钩，注重立场博弈、心理试探与反转节奏，减少拖沓铺垫，让每一次交手都有实打实的筹码变化。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-bizarre',
    name: '荒诞猎奇脑洞',
    desc: '一本正经写奇诡设定，冷幽默与反常识想象力。',
    sample: '周一早高峰，他发现自己左臂长出了一截带鱼鳞的尾巴，但地铁还是得挤。',
    prompt:
      '用一本正经的冷静笔触演绎荒诞、非人或超现实设定：尊重奇葩世界观的内在逻辑，善用日常琐事与离奇异象的反差制造独特趣味与想象力。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-firstperson',
    name: '第一人称沉浸',
    desc: '贴身视角、强烈主观代入感与细微心跳起伏。',
    sample: '我盯着门缝里漏进来的那一线冷光，数到第七下呼吸时，钥匙终于转了。',
    prompt:
      '严格采用第一人称「我」的贴身局限视角：细腻呈现感官直觉、心跳呼吸、猜疑与瞬间情绪波动，让读者身临其境地感受未知与压迫。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-bright',
    name: '轻快日常治愈',
    desc: '节奏明快、对话机敏风趣、轻松温暖有烟火气。',
    sample: '星期天的阳光刚斜过窗台，猫就已经把她的草稿本踩出了三个梅花印。',
    prompt:
      '保持明朗轻快的叙事节奏：对话机敏鲜活、带点恰到好处的幽默感，用温暖轻巧的生活细节与互动治愈人心。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-fast',
    name: '爽感强钩子',
    desc: '章末留钩、冲突利落、情绪释放痛快直接。',
    sample: '话音未落，大殿穹顶轰然裂开一道剑光，满座哗然。',
    prompt:
      '注重强戏剧冲突与爽快节奏：段落利落干脆、视觉冲击力强，重视伏笔回收、身份反差与高燃爆发，每轮结尾自然留下引人追读的悬念钩子。',
    category: 'general',
    builtin: true,
  },

  // --- Adult-Only Writing Presets (strictly gated by settings.isAdult) ---
  {
    id: 'st-adult-sensual',
    name: '湿热感官 (18+)',
    desc: '侧重体温、呼吸、触觉与失控沉溺的细腻描写。',
    sample: '滚烫的呼吸扑在耳后腺体旁，衬衫领口被扯开时，指腹顺着锁骨一路下滑。',
    prompt:
      '【成年向感官笔法】以高度细腻、潮热而具文学质感的笔触刻画亲密接触：重点描写体温升高、呼吸紊乱、肌肤触感、气味/信息素交融与理智失守的细微层次，拒绝敷衍快进或生硬术语。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
  {
    id: 'st-adult-dark',
    name: '暗欲压迫 (18+)',
    desc: '危险诱惑、强势掌控、边缘试探与禁忌张力。',
    sample: '他单手扣住手腕按在冰凉的墙面上，低哑的笑声擦过颈侧脉搏。',
    prompt:
      '【成年向暗欲张力】强化支配与抗拒、危险试探、强势压迫与沉沦失控的戏剧张力：着重描写肢体力量差、低哑耳语、微妙屈服与理智崩塌边缘的拉扯。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
  {
    id: 'st-adult-direct',
    name: '直白炽热 (18+)',
    desc: '坦诚直白、不遮掩回避的亲密与肉欲描写。',
    sample: '夜灯昏黄，床单在指节收紧的瞬间揉出深深的褶皱。',
    prompt:
      '【成年向直白炽热】在符合双方角色设定与剧情逻辑的前提下，采用坦诚、饱满、不刻意打码回避的成年向描写，兼顾感官冲击力、动作连贯性与角色情绪反应。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
  {
    id: 'st-adult-yandere',
    name: '病娇偏执 (18+)',
    desc: '极端占有、脆弱痴缠与失控囚禁的暗黑深情。',
    sample: '「别怕，我只是把门锁换了——你连逃跑时发抖的样子都这么漂亮。」',
    prompt:
      '【成年向病娇偏执】深入刻画偏执占有欲、扭曲温柔、不安嫉妒与窒息般的亲密依赖：在温柔哄慰与极端控制之间切换，突出人物脆弱又危险的心理反差。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
  {
    id: 'st-adult-nonhuman',
    name: '人外异色 (18+)',
    desc: '非人感官差异、奇异生理结构与未知沉沦。',
    sample: '冰凉潮湿的鳞片与温热触须同时缠上脚踝，带着非人的耐心缓缓收紧。',
    prompt:
      '【成年向人外异色】充分展现非人/兽态/异种角色的生理与感官异质性（体温差、毛皮鳞片、尾翼触须、信息素或异种本能），营造猎奇而极具沉浸感的感官体验。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
  {
    id: 'st-adult-tender',
    name: '柔情缠绵 (18+)',
    desc: '温柔缱绻、满含爱意、细水长流的亲密安抚。',
    sample: '他吻去眼角渗出的湿意，动作放得极轻，一遍遍低声唤着那个名字。',
    prompt:
      '【成年向柔情缠绵】注重爱意流动、耐心引导与情绪安抚：以温热舒缓的节奏描写亲吻、相拥与亲密互动中的珍视、回应与事后温存，甜暖入骨。',
    category: 'adult',
    adultOnly: true,
    builtin: true,
  },
];

export interface WizardGenreItem {
  name: string;
  desc: string;
  styleId: string;
  group: 'classic' | 'quirky' | 'adult';
  adultOnly?: boolean;
}

export const WIZARD_GENRES: WizardGenreItem[] = [
  // Classic & Popular Genres
  { name: '古风悬疑', desc: '细雨孤驿、旧案微光', styleId: 'st-ink', group: 'classic' },
  { name: '都市怪谈', desc: '深夜地铁、规则异象', styleId: 'st-uncanny', group: 'classic' },
  { name: '文艺悬疑', desc: '海雾钟楼、慢热诗意', styleId: 'st-poetic', group: 'classic' },
  { name: '日常治愈', desc: '晴朗午后、轻盈对话', styleId: 'st-bright', group: 'classic' },
  { name: '西幻奇谭', desc: '星穹魔法、古堡契约', styleId: 'st-gothic', group: 'classic' },
  { name: '赛博科幻', desc: '霓虹义体、失控程序', styleId: 'st-cinematic', group: 'classic' },
  { name: '现代都市', desc: '暗流拉扯、情感博弈', styleId: 'st-realist', group: 'classic' },
  { name: '仙侠修真', desc: '剑骨问心、宗门旧怨', styleId: 'st-ink', group: 'classic' },
  { name: '无限流', desc: '副本求生、高智破局', styleId: 'st-sharp', group: 'classic' },
  { name: '末世废土', desc: '荒原公路、孤城守望', styleId: 'st-cinematic', group: 'classic' },
  { name: '民国谍影', desc: '雾都暗码、乱世浮沉', styleId: 'st-tension', group: 'classic' },
  { name: '克苏鲁', desc: '不可名状、理智边缘', styleId: 'st-uncanny', group: 'classic' },

  // Quirky / Weird / High-Concept Tropes (always visible)
  { name: '非人 / 异种', desc: '神明、触手、人外寄宿', styleId: 'st-bizarre', group: 'quirky' },
  { name: '变身 / 异物化', desc: '化猫成犬、器灵植物', styleId: 'st-bizarre', group: 'quirky' },
  { name: '病娇执念', desc: '极端占有、失控偏爱', styleId: 'st-tension', group: 'quirky' },
  { name: '穿书反派', desc: '手握剧本、逆转命运', styleId: 'st-fast', group: 'quirky' },
  { name: '梦核后室', desc: '错位回廊、荒诞循环', styleId: 'st-uncanny', group: 'quirky' },
  { name: '疯批美学', desc: '失序逻辑、反差荒诞', styleId: 'st-sharp', group: 'quirky' },

  // 18+ Complex Orientation & Niche Tropes (strictly hidden unless settings.isAdult === true)
  { name: 'ABO', desc: '信息素、腺体标记与分化', styleId: 'st-adult-sensual', group: 'adult', adultOnly: true },
  { name: 'BL / 耽美', desc: '双男主宿命羁绊与拉扯', styleId: 'st-tension', group: 'adult', adultOnly: true },
  { name: 'GL / 百合', desc: '双女主细腻张力与纠葛', styleId: 'st-tension', group: 'adult', adultOnly: true },
  { name: '人兽 / 兽人', desc: '兽态化形、野性契约', styleId: 'st-adult-nonhuman', group: 'adult', adultOnly: true },
  { name: '男生子', desc: '特殊体质、孕期羁绊', styleId: 'st-adult-tender', group: 'adult', adultOnly: true },
  { name: '双性', desc: '特殊生理、隐秘张力', styleId: 'st-adult-sensual', group: 'adult', adultOnly: true },
  { name: '哨兵向导', desc: '精神图景、结合热疏导', styleId: 'st-adult-sensual', group: 'adult', adultOnly: true },
  { name: '触手 / 异种繁殖', desc: '非人缠绕、失控沉溺', styleId: 'st-adult-nonhuman', group: 'adult', adultOnly: true },
  { name: '禁忌背德', desc: '身份错位、越界吸引', styleId: 'st-adult-dark', group: 'adult', adultOnly: true },
  { name: '强制 / 囚禁', desc: '笼中雀鸟、掌控臣服', styleId: 'st-adult-yandere', group: 'adult', adultOnly: true },
  { name: '骨科 / 伪骨科', desc: '血缘牵绊、暗流试探', styleId: 'st-adult-dark', group: 'adult', adultOnly: true },
  { name: '修罗场 / NTR', desc: '多角拉扯、嫉妒占有', styleId: 'st-adult-dark', group: 'adult', adultOnly: true },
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

/**
 * Merge latest built-in presets with any user-saved custom styles so existing
 * IndexedDB users automatically receive newly added presets & 18+ presets.
 */
export function mergeBuiltinStyles(existing: WritingStyle[] | undefined): WritingStyle[] {
  const customOnly = (existing ?? []).filter((s) => !s.builtin);
  const byId = new Map((existing ?? []).map((s) => [s.id, s]));
  const builtins = DEFAULT_STYLES.map((def) => {
    const prev = byId.get(def.id);
    return prev ? { ...def, prompt: prev.prompt || def.prompt } : { ...def };
  });
  return [...builtins, ...customOnly];
}

export function getThemeMeta(id: AppThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function getReadingThemeMeta(id: ReadingThemeId): ReadingThemeMeta {
  return READING_THEMES.find((t) => t.id === id) ?? READING_THEMES[0];
}
