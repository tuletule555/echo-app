export type AppThemeId = 'mist' | 'twilight' | 'dew' | 'void' | 'inkpine' | 'obsidian';

export type ReadingThemeId = 'follow' | 'paper' | 'mistgray' | 'inknight' | 'deepblue';

export type ScreenId =
  | 'home'
  | 'assets'
  | 'reader'
  | 'book-settings'
  | 'settings'
  | 'wizard';

export type AssetType = 'character' | 'worldbook' | 'preset' | 'rule';

export type TextProtocol = 'auto' | 'openai' | 'anthropic' | 'gemini';

export type ImageProtocol = 'auto' | 'openai' | 'seedream' | 'flux' | 'imagen' | 'comfyui';

export interface TextApiConfig {
  id: string;
  provider: string;
  protocol: TextProtocol;
  name: string;
  url: string;
  key: string;
  model: string;
  latency: string;
  ok: boolean;
  lastTestedAt?: number;
}

export interface ImageApiConfig {
  id: string;
  provider: string;
  protocol: ImageProtocol;
  name: string;
  url: string;
  key: string;
  model: string;
  latency: string;
  ok: boolean;
  lastTestedAt?: number;
  comfyWorkflowJson?: string;
}

export interface UserPersona {
  id: string;
  name: string;
  bio: string;
  active: boolean;
}

export interface WritingStyle {
  id: string;
  name: string;
  desc: string;
  sample: string;
  prompt: string;
  category?: 'general' | 'adult';
  adultOnly?: boolean;
  builtin?: boolean;
}

export interface GenerationParams {
  contextK: number;
  maxTokens: number;
  temp: number;
  topP: number;
}

export type DetailLevel = 'concise' | 'balanced' | 'rich' | 'immersive';

export interface EngineSettings {
  loreDepth: number;
  autoSummary: boolean;
  foldCoT: boolean;
  antiSlop: boolean;
  macroCompat: boolean;
  autoChoices: boolean;
  /** Approximate target Chinese character count per generation turn (e.g. 200-2500) */
  targetWordCount: number;
  /** Narrative descriptive richness */
  detailLevel: DetailLevel;
}

export interface GlobalSettings {
  id: 'singleton';
  theme: AppThemeId;
  defaultReadingTheme: ReadingThemeId;
  fontSize: number;
  isAdult: boolean;
  defaultTextApiId: string | null;
  defaultImageApiId: string | null;
  defaultStyleId: string;
  params: GenerationParams;
  engine: EngineSettings;
  textApis: TextApiConfig[];
  imageApis: ImageApiConfig[];
  personas: UserPersona[];
  styles: WritingStyle[];
}

export type LorebookLogic = 'AND_ANY' | 'NOT_ALL' | 'NOT_ANY' | 'AND_ALL';
export type LorebookPosition = 'before_char' | 'after_char' | 'at_depth';

export interface LorebookEntry {
  id: string;
  keys: string[];
  secondaryKeys: string[];
  content: string;
  comment?: string;
  enabled: boolean;
  constant: boolean;
  selective: boolean;
  selectiveLogic: LorebookLogic;
  useRegex: boolean;
  caseSensitive: boolean;
  order: number;
  position: LorebookPosition;
  depth: number;
  probability: number;
  preventRecursion: boolean;
  excludeRecursion: boolean;
}

export interface WorldbookData {
  scanDepth?: number;
  tokenBudget?: number;
  recursiveScanning?: boolean;
  entries: LorebookEntry[];
}

export interface CharacterCardData {
  spec?: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  system_prompt: string;
  post_history_instructions: string;
  creator_notes: string;
  alternate_greetings?: string[];
  tags?: string[];
  appearancePrompt?: string;
  character_book?: WorldbookData;
  extensions?: Record<string, unknown>;
}

export interface PresetPromptItem {
  identifier: string;
  name: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  enabled: boolean;
  marker?: boolean;
  injection_position?: number;
  injection_depth?: number;
}

export interface PresetData {
  systemPrompt: string;
  postHistoryInstructions?: string;
  promptOrder?: string[];
  prompts?: PresetPromptItem[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
}

export type RegexPlacement = 'user_input' | 'ai_output' | 'prompt_only';

export interface RegexRuleData {
  findRegex: string;
  replaceString: string;
  trimStrings: string[];
  placement: RegexPlacement[];
  disabled: boolean;
  substituteRegex?: 'none' | 'raw' | 'escaped';
}

export interface Asset {
  id: string;
  type: AssetType;
  name: string;
  tag: string;
  bio: string;
  avatarBlobId?: string;
  avatarPresetId?: string;
  /** For character cards: auto-extracted embedded worldbook asset ID */
  embeddedWorldbookId?: string;
  /** For worldbooks extracted from a character card: source character asset ID */
  linkedCharId?: string;
  characterData?: CharacterCardData;
  worldbookData?: WorldbookData;
  presetData?: PresetData;
  ruleData?: RegexRuleData;
  createdAt: number;
  updatedAt: number;
}

export interface ChapterMeta {
  id: string;
  title: string;
  index: number;
  rootNodeId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AuthorsNote {
  text: string;
  depth: number;
  enabled: boolean;
}

export interface TavernCompatSettings {
  recursiveLore: boolean;
  charNote: boolean;
  macros: boolean;
  syncChatMemory: boolean;
}

export interface Book {
  id: string;
  title: string;
  genre: string;
  worldview?: string;
  /** Per-book adult creative toggle (only available when Global Settings isAdult is enabled) */
  adultMode?: boolean;
  chapters: ChapterMeta[];
  activeChapterId: string;
  progress: number;
  apiId: string | null;
  imageApiId: string | null;
  styleId: string;
  readingTheme: ReadingThemeId;
  presentCharIds: string[];
  mountedAssetIds: string[];
  authorsNote: AuthorsNote;
  tavernCompat: TavernCompatSettings;
  currentChoices?: string[];
  createdAt: number;
  updatedAt: number;
}

export type VariantSource = 'ai' | 'user' | 'tavern_compile' | 'import';

export interface NodeVariant {
  id: string;
  text: string;
  speaker: string | null;
  charId: string | null;
  mood?: string;
  illustrationBlobId?: string;
  /** Direct remote image URL fallback when browser CORS prevents blob caching */
  illustrationUrl?: string;
  illustrationModel?: string;
  illustrationPrompt?: string;
  rawThinking?: string;
  source: VariantSource;
  createdAt: number;
}

export interface StoryNode {
  id: string;
  bookId: string;
  chapterId: string;
  turnId?: string;
  parentId: string | null;
  activeChildId: string | null;
  variants: NodeVariant[];
  activeVariantIdx: number;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryEntry {
  id: string;
  bookId: string;
  chapterId?: string;
  text: string;
  active: boolean;
  source: 'manual' | 'auto_summary' | 'tavern_sync';
  createdAt: number;
}

export interface TavernMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  rawThinking?: string;
  createdAt: number;
  compiledToNodeId?: string;
}

export interface TavernSession {
  id: string;
  bookId: string;
  charId: string;
  anchorChapterId: string;
  anchorNodeId: string | null;
  messages: TavernMessage[];
  updatedAt: number;
}

export interface MediaBlobRecord {
  id: string;
  mimeType: string;
  blob: Blob;
  prompt?: string;
  modelName?: string;
  createdAt: number;
}

export interface TheaterBeat {
  id: string;
  nodeId: string;
  variantIdx: number;
  text: string;
  speaker: string | null;
  charId: string | null;
  mood?: string;
}

export type ExportScope = 'main' | 'branches' | 'full';
export type ExportFormat = 'txt' | 'md' | 'json' | 'zip';
