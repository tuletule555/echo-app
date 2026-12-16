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

export const DETAIL_LEVEL_OPTIONS: Array<{
  id: 'concise' | 'balanced' | 'rich' | 'immersive';
  label: string;
  desc: string;
  directive: string;
}> = [
  {
    id: 'concise',
    label: '凝练留白',
    desc: '动作利落、不拖沓，重对话与留白',
    directive: '描写密度【凝练留白】：精简修饰语，用干净利落的动作与简短对白推进，点到为止、多留余味。',
  },
  {
    id: 'balanced',
    label: '自然均衡',
    desc: '情节、环境与微表情比例协调',
    directive: '描写密度【自然均衡】：平衡情节推进、对话交锋与必要的环境/微动作刻画，节奏流畅耐读。',
  },
  {
    id: 'rich',
    label: '细腻丰富',
    desc: '放大感官、神态、氛围与心理层次',
    directive: '描写密度【细腻丰富】：充分展开光线、温度、触感、气味、停顿与细微情绪变化，让每个互动片段都饱满立体。',
  },
  {
    id: 'immersive',
    label: '极致沉浸',
    desc: '慢镜头电影级细节，极强临场张力',
    directive: '描写密度【极致沉浸】：采用慢镜头特写笔法，细致铺陈呼吸节拍、肢体微距接触、潜台词心理暗涌与空间氛围，拉满临场沉浸感。',
  },
];

/**
 * Built-in publication-grade Writing Presets (unified replacement for the old "文风" concept).
 * Adult-only presets (`adultOnly: true`) are strictly hidden unless both Global `isAdult` AND per-book `adultMode` are enabled.
 */
export const DEFAULT_STYLES: WritingStyle[] = [
  // --- General Refined Writing Presets ---
  {
    id: 'st-cinematic',
    name: '电影白描',
    desc: '镜头调度感强、动作与景物留白，绝不心理说教。',
    sample: '秋雨在亥时骤然变急，檐角坠下的水线几乎连成一道灰白的帘子。',
    prompt:
      '【电影白描 / 镜头调度】严格用“摄影机能拍到、麦克风能录到”的具象细节讲故事：以视线落点、指节停顿、器物声响、光影切面替代直白情绪宣泄；严禁出现“他感到非常难过/心中五味杂陈”等心理总结，情绪必须藏在动作差与半拍沉默里，句式干净利落，段落收尾留有画面余韵。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-ink',
    name: '清冷古韵',
    desc: '疏朗雅致、古风白话，重器物气候与宿命感。',
    sample: '羊角灯影微摇，松烟墨香混着潮冷的夜雨，漫过半卷未干的账册。',
    prompt:
      '【清冷古韵 / 志怪雅话】采用疏朗克制的古典白话（近明清笔记与新派古典小说质感），长短句错落如呼吸：善用器物名物（青瓷、灯花、竹骨、朱砂、松烟）、时令雨雪与冷暖光影烘托风骨；对白含蓄藏锋、礼数里带试探，彻底杜绝廉价四字成语堆砌与浮夸古偶腔。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-realist',
    name: '细腻写实',
    desc: '现代出版小说质感，烟火气、对话自然鲜活。',
    sample: '便利店的冷气吹得人后颈发凉，他把找零的硬币一枚枚压在发票上。',
    prompt:
      '【细腻写实 / 现代出版质感】写活当代真实生活肌理：捕捉地铁风压、便利店冷气、纸杯水汽、手机屏幕微光等具体触感；对话高度口语化且带潜台词（人往往不会把真心话直接说出口，而是借琐事绕弯、打断或转移话题），心理描写贴近真实人的犹豫、体面与微小自私。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-tension',
    name: '慢热拉扯',
    desc: '眼神交锋、克制试探、情感暗涌与极限推拉。',
    sample: '指尖擦过杯壁的瞬间两人都没躲，空气里只剩冰块撞击玻璃的轻响。',
    prompt:
      '【慢热极限拉扯 / 高级性张力】核心技法是“近在咫尺却偏偏克制”：放慢关键交互的呼吸节拍，细写眼神胶着、领口袖口摩擦、呼吸轻扫与欲言又止的停顿；对话讲究推拉反问、口是心非与越界边缘的试探，绝不草率直白表白，把心动、试探与暗涌推到临界点。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-uncanny',
    name: '冷峻怪谈',
    desc: '理性笔触暗藏规则错位与细思极恐的异样感。',
    sample: '电子屏上的倒计时停在 00:01，可玻璃反光里多出了一个人的影子。',
    prompt:
      '【冷峻怪谈 / 规则异常】用近乎冷静、精确、克制的日常观察笔触去记录不可理喻的细微违和（多出的台阶、错位的倒影、反常的礼貌、时间差一秒的回声）；越平静越令人脊背发凉，禁止廉价血浆与“好可怕啊”式惊呼，依靠逻辑裂痕与信息差制造持久寒意。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-poetic',
    name: '湿冷意识流',
    desc: '绵密感官与心理暗涌，诗意空灵而具穿透力。',
    sample: '雾气漫过防波堤时，旧钟楼的铜摆像一段被遗忘的呼吸停在半空。',
    prompt:
      '【湿冷意识流 / 文艺余韵】注重湿度、色温、气味与声音的通感描写，允许当下感官自然钩起记忆碎片与隐秘联想；文字沉静绵密、有独特节奏与诗意隐喻，但在空灵之下始终保持清晰的故事主线与情感锚点，不流于空洞矫情。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-gothic',
    name: '华丽暗黑哥特',
    desc: '浓墨重彩西幻/暗黑美学，繁复意象与宿命张力。',
    sample: '彩绘玻璃滤下暗红的暮光，银烛泪沿着青铜烛台缓缓凝成冰冷的荆棘。',
    prompt:
      '【华丽暗黑哥特 / 宿命美学】善用浓墨重彩的古典戏剧构图：石砌穹顶、烛泪、丝绒、冷银、血色、玫瑰与长阴影交织；人物举止带危险的优雅与神经质的克制，对白华美而带冷酷反讽，营造颓美、庄严又步步紧逼的命运感。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-sharp',
    name: '锋利高智博弈',
    desc: '快节奏交锋、台词带刺、智斗权谋信息密度高。',
    sample: '「你藏起第三页的动作很稳，可惜忘了擦掉袖口沾着的印泥。」',
    prompt:
      '【锋利高智博弈 / 强对话交锋】每一段都要推进实质信息或立场筹码：台词精炼带刺、字字藏机锋，善于通过反问、偷换概念、细节证伪与沉默施压完成交手；减少冗长风景铺垫，把悬念、反转和智商压制写得利落透彻。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-bizarre',
    name: '荒诞猎奇脑洞',
    desc: '一本正经写奇诡设定，冷幽默与反常识想象力。',
    sample: '周一早高峰，他发现自己左臂长出了一截带鱼鳞的尾巴，但地铁还是得挤。',
    prompt:
      '【荒诞猎奇 / 冷面脑洞】用一本正经的写实逻辑认真推演离奇设定（异种、变形、怪诞规则、超现实日常）：越是荒诞的现象越要落实到细枝末节的真实触感与生活麻烦上，制造冷峻反差幽默与令人拍案的奇诡想象力。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-firstperson',
    name: '第一人称沉浸',
    desc: '贴身视角、强烈主观代入感与细微心跳起伏。',
    sample: '我盯着门缝里漏进来的那一线冷光，数到第七下呼吸时，钥匙终于转了。',
    prompt:
      '【第一人称「我」强代入】严格锁定第一人称局限视角，绝不偷窥他人未表现出的内心：让读者透过「我」的呼吸、视线盲区、瞬间误判、心跳鼓噪与微弱自嘲体验故事，语言有鲜明个人声线与贴身真实感。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-bright',
    name: '轻快日常治愈',
    desc: '节奏明快、对话机敏风趣、轻松温暖有烟火气。',
    sample: '星期天的阳光刚斜过窗台，猫就已经把她的草稿本踩出了三个梅花印。',
    prompt:
      '【轻快治愈 / 机敏松弛】保持明亮轻盈的叙事节拍：对话自然逗趣、有来有往、不刻意装傻卖萌；善用食物香气、午后光斑、小动物与朋友间默契互怼等生动细节传递温暖治愈感，读来轻松嘴角上扬。',
    category: 'general',
    builtin: true,
  },
  {
    id: 'st-fast',
    name: '爽感强钩子',
    desc: '章末留钩、冲突利落、情绪释放痛快直接。',
    sample: '话音未落，大殿穹顶轰然裂开一道剑光，满座哗然。',
    prompt:
      '【强节奏网文爽感】严格控制“蓄压→爆发→余波留钩”的爽点节奏：段落短促有力、画面冲击感强，打脸/揭底/反杀毫不拖泥带水，旁观者反应精准烘托气场，每轮结尾精准卡在下一个情绪钩子上。',
    category: 'general',
    builtin: true,
  },

  // --- Adult-Only Writing Presets (strictly gated by BOTH settings.isAdult AND book.adultMode) ---
  {
    id: 'st-adult-sensual',
    name: '湿热感官 (18+)',
    desc: '侧重体温、呼吸、触觉与失控沉溺的细腻描写。',
    sample: '滚烫的呼吸扑在耳后腺体旁，衬衫领口被扯开时，指腹顺着锁骨一路下滑。',
    prompt:
      '【成年向·湿热感官美学】以极高文学质感与慢镜头感官精度刻画亲密互动：重点渲染体温飙升、潮热喘息、皮肤微颤、指腹力道、气味/信息素交缠与克制崩塌的临界过程；重视动作连贯性与双方情绪回应，绝不敷衍跳过，也杜绝机械廉价术语。',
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
      '【成年向·暗欲掌控与禁忌张力】深入刻画权力差、强势压迫、抗拒与沉沦的边缘博弈：着重描写力量悬殊带来的肢体束缚、低哑耳语、羞耻与悸动交织的生理反应，以及理智防线在试探中被一点点瓦解的危险快感。',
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
      '【成年向·直白炽热实写】在贴合角色性格与剧情逻辑的前提下，采用坦诚、充分、不刻意打码留白或草草拉灯的成年向描写；兼顾动作细节连贯、感官刺激层次与角色情动时的失态神情、颤音和语言互动。',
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
      '【成年向·病娇偏执占有】聚焦扭曲炽烈的占有欲、患得患失的脆弱与窒息般的亲密依赖：在轻声细语的病态宠溺与不容挣脱的强势掌控之间骤然切换，细写对方战栗、依赖与纠缠共生的暗黑情感张力。',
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
      '【成年向·人外异种感官】充分放大非人/兽态/触手/神明角色的生理与感官异质性（冷热体表反差、毛皮鳞片质感、非人本能、特殊标记与奇异生理结构），写出既陌生颤栗又极具沉溺感的异色亲密张力。',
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
      '【成年向·柔情缠绵治愈】以满溢的珍视、耐心引导与情绪安抚为核心：舒缓细腻地描写亲吻、十指相扣、体温相贴、耳畔低哄与事后温存，让亲密接触成为情感彻底交付与彼此治愈的温柔仪式。',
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
      targetWordCount: 600,
      detailLevel: 'balanced',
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
 * IndexedDB users automatically receive upgraded built-in prompts & presets.
 */
export function mergeBuiltinStyles(existing: WritingStyle[] | undefined): WritingStyle[] {
  const customOnly = (existing ?? []).filter((s) => !s.builtin);
  const builtins = DEFAULT_STYLES.map((def) => ({ ...def }));
  return [...builtins, ...customOnly];
}

export function getThemeMeta(id: AppThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function getReadingThemeMeta(id: ReadingThemeId): ReadingThemeMeta {
  return READING_THEMES.find((t) => t.id === id) ?? READING_THEMES[0];
}
