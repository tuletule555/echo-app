import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { repo, saveOrShareFile } from '@/db/repositories';
import {
  createDefaultGlobalSettings,
  getThemeMeta,
} from '@/db/defaults';
import {
  getActivePath,
  getActiveVariant,
  getNodeBranchMeta,
  makeId,
} from '@/core/narrative/storyTree';
import { composeNarrativePrompt } from '@/core/narrative/contextComposer';
import {
  applyRegexRules,
  extractThinkingFromStream,
} from '@/core/compat/regexEngine';
import {
  extractChoicesFromOutput,
  parseMultiParagraphOutput,
  parseStandaloneChoices,
  stripImplicitTagsForDisplay,
} from '@/core/narrative/theaterParser';
import { completeText, streamTextCompletion } from '@/core/api/textGateway';
import {
  buildIllustrationPrompt,
  generateIllustration,
} from '@/core/api/imageGateway';
import { importLocalFile } from '@/core/compat/importers';
import type {
  AppThemeId,
  Asset,
  Book,
  ExportFormat,
  ExportScope,
  GlobalSettings,
  MemoryEntry,
  ScreenId,
  StoryNode,
  TavernMessage,
  TextApiConfig,
  WritingStyle,
} from '@/types/models';

export interface BookStatSummary {
  words: number;
  branches: number;
  excerpt: string;
}

export interface StreamState {
  active: boolean;
  mode: 'continue' | 'rewrite' | 'branch' | 'compile' | null;
  targetNodeId: string | null;
  visibleText: string;
  thinkingText: string;
  inThinking: boolean;
  error: string | null;
  lastRetryPayload: {
    mode: 'continue' | 'rewrite' | 'branch';
    directorInstruction?: string;
    targetNodeId?: string;
  } | null;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  okLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface EchoStore {
  ready: boolean;
  settings: GlobalSettings;
  books: Book[];
  bookStats: Record<string, BookStatSummary>;
  assets: Asset[];
  activeNodes: StoryNode[];
  activeMemories: MemoryEntry[];
  previousChapterExcerpt: string;

  screen: ScreenId;
  prevScreen: 'home' | 'assets';
  focusBookId: string | null;
  activeBookId: string | null;

  theaterOpen: boolean;
  theaterIdx: number;
  theaterAuto: boolean;

  tavernOpen: boolean;
  tavernCharId: string | null;
  tavernQuote: string | null;

  importSheetOpen: boolean;
  settingsInitialSub: string | null;
  inSubTier: boolean;

  toast: string | null;
  confirmDialog: ConfirmDialogState | null;

  stream: StreamState;
  choicesLoading: boolean;
  directorDraftLoading: boolean;
  illustratingNodeId: string | null;
  illustratingStage: string;
  illustrationError: { nodeId: string; message: string } | null;

  bootstrap: () => Promise<void>;
  showToast: (msg: string) => void;
  openConfirm: (cfg: ConfirmDialogState) => void;
  closeConfirm: () => void;

  setScreen: (screen: ScreenId, opts?: { settingsSub?: string | null }) => void;
  setInSubTier: (inSub: boolean) => void;
  setFocusBookId: (id: string | null) => void;
  cycleFocusBook: () => void;
  setImportSheetOpen: (open: boolean) => void;

  setTheme: (theme: AppThemeId) => Promise<void>;
  updateSettings: (updater: (prev: GlobalSettings) => GlobalSettings) => Promise<void>;

  openBook: (bookId: string, openTheaterAfter?: boolean) => Promise<void>;
  refreshActiveBookData: () => Promise<void>;
  updateBook: (book: Book) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  switchChapter: (chapterId: string) => Promise<void>;
  addChapter: (title?: string) => Promise<void>;
  renameChapter: (chapterId: string, title: string) => Promise<void>;

  createBookFromWizard: (params: {
    title: string;
    genre: string;
    worldview?: string;
    charIds: string[];
    presetAssetIds?: string[];
    styleId: string;
    adultMode?: boolean;
    apiId: string | null;
    opening: string;
  }) => Promise<Book>;

  saveAsset: (asset: Asset) => Promise<Asset>;
  deleteAsset: (assetId: string) => Promise<void>;
  importFromFile: (file: File) => Promise<void>;

  addMemory: (text: string, source?: MemoryEntry['source']) => Promise<void>;
  toggleMemory: (id: string) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  runAutoSummary: (silent?: boolean) => Promise<void>;

  // StoryTree operations
  cycleNodeVariant: (nodeId: string) => Promise<void>;
  selectNodeVariant: (nodeId: string, idx: number) => Promise<void>;
  switchNodeSibling: (nodeId: string, targetSiblingId: string) => Promise<void>;
  editNodeText: (nodeId: string, text: string) => Promise<void>;
  deleteNodeFromPath: (nodeId: string) => Promise<void>;
  rewindToNode: (targetNodeId: string) => Promise<void>;

  // Narrative AI streaming, choices & illustration
  runContinue: (
    directorInstruction?: string,
    opts?: { afterNodeId?: string | null; appendUserBubble?: boolean }
  ) => Promise<void>;
  runRewriteNode: (nodeId: string, instruction?: string) => Promise<void>;
  runRewriteTurn: (firstNodeId: string, lastNodeId: string) => Promise<void>;
  runForkBranchNode: (nodeId: string, instruction?: string) => Promise<void>;
  generateChoices: (silent?: boolean) => Promise<void>;
  generateDirectorInstruction: () => Promise<string | null>;
  clearChoices: () => Promise<void>;
  retryLastStream: () => Promise<void>;
  clearStreamError: () => void;
  abortStream: () => void;
  generateNodeIllustration: (nodeId: string) => Promise<void>;

  // Theater
  enterTheater: (startIdx?: number) => void;
  exitTheater: () => void;
  setTheaterIdx: (idx: number) => void;
  setTheaterAuto: (auto: boolean) => void;

  // Tavern (Unified StoryTree Viewport)
  openTavern: (charId?: string | null, quote?: string | null) => void;
  closeTavern: () => void;
  compileTavernToStory: (charId: string, messages: TavernMessage[]) => Promise<void>;

  // Export & Backup
  exportBook: (bookId: string, fmt: ExportFormat, scope: ExportScope) => Promise<void>;
  exportFullBackup: (includeMedia: boolean) => Promise<void>;
  restoreBackupFile: (file: File) => Promise<void>;
  clearAllLocalData: () => Promise<void>;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let activeStreamAbort: AbortController | null = null;

/**
 * Loads the trailing paragraphs of the immediately preceding chapter (plus brief earlier chapter titles)
 * so Chapter 2+ seamlessly retains memory & scene continuity from Chapter 1.
 */
async function loadPreviousChapterExcerpt(book: Book): Promise<string> {
  const chIdx = book.chapters.findIndex((c) => c.id === book.activeChapterId);
  if (chIdx <= 0) return '';

  const parts: string[] = [];
  if (chIdx > 1) {
    const earlier = book.chapters
      .slice(0, chIdx - 1)
      .map((c) => c.title)
      .join(' → ');
    parts.push(`更早章节脉络：${earlier}`);
  }

  // Walk backwards to find the most recent non-empty previous chapter
  for (let i = chIdx - 1; i >= 0; i--) {
    const prevCh = book.chapters[i];
    const prevNodes = await repo.listChapterNodes(book.id, prevCh.id);
    const prevPath = getActivePath(prevNodes, prevCh.rootNodeId);
    if (!prevPath.length) continue;

    const tailLines: string[] = [];
    let chars = 0;
    for (let j = prevPath.length - 1; j >= 0; j--) {
      const v = getActiveVariant(prevPath[j]);
      if (!v?.text) continue;
      const line = v.speaker ? `${v.speaker}：${v.text}` : v.text;
      if (tailLines.length > 0 && chars + line.length > 1600) break;
      tailLines.unshift(line);
      chars += line.length;
    }
    if (tailLines.length) {
      parts.push(`上一章《${prevCh.title}》结尾片段：\n${tailLines.join('\n\n')}`);
      break;
    }
  }

  return parts.join('\n\n');
}

function getEffectiveMaxTokens(settings: GlobalSettings): number {
  const target = settings.engine.targetWordCount || 600;
  // ~2 tokens per Chinese char + headroom for choices/thinking
  const needed = Math.ceil(target * 2.2) + 360;
  return Math.min(8192, Math.max(settings.params.maxTokens, needed));
}

function applyThemeToDocument(themeId: AppThemeId, fontSize: number) {
  const meta = getThemeMeta(themeId);
  document.documentElement.setAttribute('data-theme', themeId);
  document.documentElement.style.setProperty('--prose-size', `${fontSize}px`);
  const themeColorMeta = document.getElementById('meta-theme-color');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', meta.themeColor);
  }
  if (Capacitor.isNativePlatform()) {
    StatusBar.setStyle({
      style: meta.group === 'dark' ? Style.Dark : Style.Light,
    }).catch(() => {});
  }
}

function getEffectiveTextApi(settings: GlobalSettings, book: Book | undefined): TextApiConfig | null {
  if (book?.apiId) {
    const found = settings.textApis.find((a) => a.id === book.apiId);
    if (found) return found;
  }
  if (settings.defaultTextApiId) {
    const def = settings.textApis.find((a) => a.id === settings.defaultTextApiId);
    if (def) return def;
  }
  return settings.textApis[0] ?? null;
}

function getEffectiveStyle(settings: GlobalSettings, book: Book | undefined): WritingStyle {
  const id = book?.styleId || settings.defaultStyleId;
  return settings.styles.find((s) => s.id === id) ?? settings.styles[0];
}

const INITIAL_STREAM: StreamState = {
  active: false,
  mode: null,
  targetNodeId: null,
  visibleText: '',
  thinkingText: '',
  inThinking: false,
  error: null,
  lastRetryPayload: null,
};

export const useEchoStore = create<EchoStore>((set, get) => ({
  ready: false,
  settings: createDefaultGlobalSettings(),
  books: [],
  bookStats: {},
  assets: [],
  activeNodes: [],
  activeMemories: [],
  previousChapterExcerpt: '',

  screen: 'home',
  prevScreen: 'home',
  focusBookId: null,
  activeBookId: null,

  theaterOpen: false,
  theaterIdx: 0,
  theaterAuto: false,

  tavernOpen: false,
  tavernCharId: null,
  tavernQuote: null,

  importSheetOpen: false,
  settingsInitialSub: null,
  inSubTier: false,

  toast: null,
  confirmDialog: null,

  stream: INITIAL_STREAM,
  choicesLoading: false,
  directorDraftLoading: false,
  illustratingNodeId: null,
  illustratingStage: '',
  illustrationError: null,

  bootstrap: async () => {
    const [settings, books, assets] = await Promise.all([
      repo.getSettings(),
      repo.listBooks(),
      repo.listAssets(),
    ]);
    applyThemeToDocument(settings.theme, settings.fontSize);

    const statsEntries = await Promise.all(
      books.map(async (b) => [b.id, await repo.getBookStats(b)] as const)
    );
    const bookStats: Record<string, BookStatSummary> = Object.fromEntries(statsEntries);

    set({
      ready: true,
      settings,
      books,
      bookStats,
      assets,
      focusBookId: books[0]?.id ?? null,
      activeBookId: books[0]?.id ?? null,
    });
  },

  showToast: (msg: string) => {
    set({ toast: msg });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: null }), 2200);
  },

  openConfirm: (cfg) => set({ confirmDialog: cfg }),
  closeConfirm: () => set({ confirmDialog: null }),

  setScreen: (screen, opts) => {
    const curr = get().screen;
    const prevScreen =
      curr === 'home' || curr === 'assets' ? curr : get().prevScreen;
    set({
      screen,
      prevScreen,
      settingsInitialSub: opts?.settingsSub ?? null,
      inSubTier: Boolean(opts?.settingsSub),
    });
  },

  setInSubTier: (inSub) => set({ inSubTier: inSub }),

  setFocusBookId: (id) => set({ focusBookId: id }),

  cycleFocusBook: () => {
    const { books, focusBookId } = get();
    if (books.length <= 1) return;
    const idx = books.findIndex((b) => b.id === focusBookId);
    const next = books[(idx + 1) % books.length];
    set({ focusBookId: next.id });
  },

  setImportSheetOpen: (open) => set({ importSheetOpen: open }),

  setTheme: async (theme) => {
    const next = { ...get().settings, theme };
    applyThemeToDocument(theme, next.fontSize);
    set({ settings: next });
    await repo.saveSettings(next);
  },

  updateSettings: async (updater) => {
    const next = updater(get().settings);
    applyThemeToDocument(next.theme, next.fontSize);
    set({ settings: next });
    await repo.saveSettings(next);
  },

  openBook: async (bookId, openTheaterAfter = false) => {
    const book = get().books.find((b) => b.id === bookId) ?? (await repo.getBook(bookId));
    if (!book) return;
    const [nodes, memories, previousChapterExcerpt] = await Promise.all([
      repo.listChapterNodes(book.id, book.activeChapterId),
      repo.listMemories(book.id),
      loadPreviousChapterExcerpt(book),
    ]);
    set({
      activeBookId: book.id,
      focusBookId: book.id,
      activeNodes: nodes,
      activeMemories: memories,
      previousChapterExcerpt,
      screen: 'reader',
      theaterOpen: openTheaterAfter,
      theaterIdx: 0,
      theaterAuto: false,
      stream: INITIAL_STREAM,
      illustrationError: null,
    });
  },

  refreshActiveBookData: async () => {
    const { activeBookId } = get();
    const books = await repo.listBooks();
    const statsEntries = await Promise.all(
      books.map(async (b) => [b.id, await repo.getBookStats(b)] as const)
    );
    const bookStats = Object.fromEntries(statsEntries);

    if (!activeBookId) {
      set({ books, bookStats, activeNodes: [], activeMemories: [], previousChapterExcerpt: '' });
      return;
    }
    const activeBook = books.find((b) => b.id === activeBookId);
    if (!activeBook) {
      set({
        books,
        bookStats,
        activeBookId: books[0]?.id ?? null,
        focusBookId: books[0]?.id ?? null,
        activeNodes: [],
        activeMemories: [],
        previousChapterExcerpt: '',
      });
      return;
    }
    const [nodes, memories, previousChapterExcerpt] = await Promise.all([
      repo.listChapterNodes(activeBook.id, activeBook.activeChapterId),
      repo.listMemories(activeBook.id),
      loadPreviousChapterExcerpt(activeBook),
    ]);
    set({ books, bookStats, activeNodes: nodes, activeMemories: memories, previousChapterExcerpt });
  },

  updateBook: async (book) => {
    const saved = await repo.saveBook(book);
    const books = get().books.map((b) => (b.id === saved.id ? saved : b));
    set({ books });
  },

  deleteBook: async (bookId) => {
    await repo.deleteBook(bookId);
    const books = await repo.listBooks();
    const statsEntries = await Promise.all(
      books.map(async (b) => [b.id, await repo.getBookStats(b)] as const)
    );
    const deletingActive = get().activeBookId === bookId;
    set({
      books,
      bookStats: Object.fromEntries(statsEntries),
      focusBookId: books[0]?.id ?? null,
      activeBookId: deletingActive ? (books[0]?.id ?? null) : get().activeBookId,
      activeNodes: deletingActive ? [] : get().activeNodes,
      activeMemories: deletingActive ? [] : get().activeMemories,
      previousChapterExcerpt: deletingActive ? '' : get().previousChapterExcerpt,
      screen: deletingActive ? 'home' : get().screen,
      theaterOpen: deletingActive ? false : get().theaterOpen,
      tavernOpen: deletingActive ? false : get().tavernOpen,
    });
    get().showToast('已删除书目');
  },

  switchChapter: async (chapterId) => {
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!book) return;
    const updated = { ...book, activeChapterId: chapterId };
    await repo.saveBook(updated);
    const [nodes, previousChapterExcerpt] = await Promise.all([
      repo.listChapterNodes(updated.id, chapterId),
      loadPreviousChapterExcerpt(updated),
    ]);
    set({
      books: get().books.map((b) => (b.id === updated.id ? updated : b)),
      activeNodes: nodes,
      previousChapterExcerpt,
      theaterIdx: 0,
      theaterAuto: false,
    });
  },

  addChapter: async (title) => {
    const bookId = get().activeBookId;
    if (!bookId) return;
    const { settings, activeNodes } = get();
    // Quietly archive previous chapter highlights into book-wide long-term memory before switching
    if (settings.engine.autoSummary && activeNodes.length > 0) {
      get().runAutoSummary(true).catch(() => {});
    }
    const updated = await repo.addChapter(bookId, title);
    const previousChapterExcerpt = await loadPreviousChapterExcerpt(updated);
    set({
      books: get().books.map((b) => (b.id === updated.id ? updated : b)),
      activeNodes: [],
      previousChapterExcerpt,
      theaterIdx: 0,
    });
    get().showToast(`已新建 ${updated.chapters[updated.chapters.length - 1].title}（已承接上章记忆）`);
  },

  renameChapter: async (chapterId, title) => {
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!book || !title.trim()) return;
    const updated: Book = {
      ...book,
      chapters: book.chapters.map((c) =>
        c.id === chapterId ? { ...c, title: title.trim(), updatedAt: Date.now() } : c
      ),
    };
    await repo.saveBook(updated);
    set({ books: get().books.map((b) => (b.id === updated.id ? updated : b)) });
    get().showToast('已更新章节名称');
  },

  createBookFromWizard: async (params) => {
    const { settings, assets } = get();
    const opening =
      params.opening.trim() ||
      `薄雾渐起，属于《${params.title}》的第一页在安静的灯光下缓缓展开。`;

    // Automatically collect & mount embedded worldbooks belonging to any selected characters
    const autoWorldbookIds: string[] = [];
    for (const cid of params.charIds) {
      const charAsset = assets.find((a) => a.id === cid);
      if (!charAsset) continue;
      for (const wb of findEmbeddedWorldbooksForChar(charAsset, assets)) {
        autoWorldbookIds.push(wb.id);
      }
    }

    const mountedAssetIds = Array.from(
      new Set([...params.charIds, ...autoWorldbookIds, ...(params.presetAssetIds ?? [])])
    );

    const { book } = await repo.createBookWithInitialParagraphs({
      title: params.title,
      genre: params.genre,
      worldview: params.worldview,
      adultMode: Boolean(settings.isAdult && params.adultMode),
      chapterTitle: '第一章 · 序幕',
      apiId: params.apiId ?? settings.defaultTextApiId,
      imageApiId: settings.defaultImageApiId,
      styleId: params.styleId,
      presentCharIds: params.charIds,
      mountedAssetIds,
      paragraphs: [{ text: opening, source: 'user' }],
    });

    await get().refreshActiveBookData();
    await get().openBook(book.id, false);
    get().showToast(
      autoWorldbookIds.length > 0
        ? `已开启《${book.title}》，并自动启用 ${autoWorldbookIds.length} 本角色内嵌世界书`
        : `已开启《${book.title}》`
    );
    return book;
  },

  saveAsset: async (asset) => {
    const saved = await repo.saveAsset(asset);
    const assets = await repo.listAssets();
    set({ assets });
    return saved;
  },

  deleteAsset: async (assetId) => {
    await repo.deleteAsset(assetId);
    const [assets, books] = await Promise.all([repo.listAssets(), repo.listBooks()]);
    set({ assets, books });
    get().showToast('已删除资产');
  },

  importFromFile: async (file) => {
    const res = await importLocalFile(file);
    if (res.kind === 'echo-backup') {
      await get().restoreBackupFile(res.file);
      return;
    }

    if (res.kind === 'character') {
      let avatarBlobId: string | undefined;
      if (res.avatarBlob) {
        avatarBlobId = await repo.putMediaBlob({
          mimeType: res.avatarBlob.mimeType,
          blob: res.avatarBlob.blob,
        });
      }
      const charAsset: Asset = { ...res.asset, avatarBlobId };
      await repo.saveAsset(charAsset);
      if (res.embeddedWorldbook) {
        await repo.saveAsset(res.embeddedWorldbook);
      }
      const assets = await repo.listAssets();
      set({ assets, importSheetOpen: false });
      get().showToast(
        res.embeddedWorldbook
          ? `已导入角色「${charAsset.name}」及内嵌世界书`
          : `已导入角色卡「${charAsset.name}」`
      );
      return;
    }

    if (res.kind === 'worldbook' || res.kind === 'preset') {
      await repo.saveAsset(res.asset);
      const assets = await repo.listAssets();
      set({ assets, importSheetOpen: false });
      get().showToast(`已导入：${res.asset.name}`);
      return;
    }

    if (res.kind === 'rules') {
      for (const a of res.assets) await repo.saveAsset(a);
      const assets = await repo.listAssets();
      set({ assets, importSheetOpen: false });
      get().showToast(`已导入 ${res.assets.length} 条正则规则`);
      return;
    }

    if (res.kind === 'novel') {
      const { settings } = get();
      const { book } = await repo.createBookWithInitialParagraphs({
        title: res.title,
        genre: res.genre,
        apiId: settings.defaultTextApiId,
        imageApiId: settings.defaultImageApiId,
        styleId: settings.defaultStyleId,
        presentCharIds: [],
        mountedAssetIds: [],
        paragraphs: [],
        initialChapters: res.chapters,
      });
      await get().refreshActiveBookData();
      set({ focusBookId: book.id, importSheetOpen: false });
      get().showToast(`已导入小说《${book.title}》（${res.chapters.length} 章）`);
    }
  },

  addMemory: async (text, source = 'manual') => {
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!book || !text.trim()) return;
    await repo.addMemory({
      bookId: book.id,
      chapterId: book.activeChapterId,
      text: text.trim(),
      active: true,
      source,
    });
    const activeMemories = await repo.listMemories(book.id);
    set({ activeMemories });
  },

  toggleMemory: async (id) => {
    const mem = get().activeMemories.find((m) => m.id === id);
    if (!mem) return;
    await repo.updateMemory({ ...mem, active: !mem.active });
    set({
      activeMemories: get().activeMemories.map((m) =>
        m.id === id ? { ...m, active: !m.active } : m
      ),
    });
  },

  deleteMemory: async (id) => {
    await repo.deleteMemory(id);
    set({ activeMemories: get().activeMemories.filter((m) => m.id !== id) });
  },

  runAutoSummary: async (silent = false) => {
    const { settings, books, activeBookId, activeNodes, assets, activeMemories } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      if (!silent) get().showToast('请先在 API 连接池配置文本模型');
      return;
    }
    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    if (!activePath.length) {
      if (!silent) get().showToast('当前章节暂无正文可提炼');
      return;
    }

    try {
      const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
      const composed = composeNarrativePrompt({
        book,
        chapterTitle: ch?.title,
        activePath,
        mountedAssets,
        memories: activeMemories,
        style: getEffectiveStyle(settings, book),
        settings,
        task: { type: 'auto_summary' },
      });
      const raw = await completeText(api, composed.messages, {
        ...settings.params,
        maxTokens: 320,
        temp: 0.35,
      });
      const { visible } = extractThinkingFromStream(raw, settings.engine.foldCoT);
      const lines = visible
        .split('\n')
        .map((l) => l.replace(/^[-*•\d.、\s]+/, '').trim())
        .filter((l) => l.length >= 6)
        .slice(0, 2);

      for (const line of lines) {
        await get().addMemory(line, 'auto_summary');
      }
      if (!silent) {
        get().showToast(lines.length ? `已提炼 ${lines.length} 条剧情记忆` : '未提取到新线索');
      }
    } catch (err) {
      if (!silent) {
        get().showToast(`提炼失败：${err instanceof Error ? err.message : String(err)}`);
      }
    }
  },

  cycleNodeVariant: async (nodeId) => {
    const node = get().activeNodes.find((n) => n.id === nodeId);
    if (!node) return;
    const meta = getNodeBranchMeta(get().activeNodes, node);

    // Cycle variants first; if single variant but multiple timeline siblings, cycle sibling branch!
    if (node.variants.length > 1) {
      const nextIdx = (node.activeVariantIdx + 1) % node.variants.length;
      const updated = await repo.updateNode({ ...node, activeVariantIdx: nextIdx });
      set({
        activeNodes: get().activeNodes.map((n) => (n.id === nodeId ? updated : n)),
      });
      get().showToast(`写法 ${nextIdx + 1}/${node.variants.length}`);
    } else if (meta.siblingCount > 1) {
      const nextSibId = meta.siblingIds[(meta.activeSiblingIdx + 1) % meta.siblingCount];
      await get().switchNodeSibling(nodeId, nextSibId);
    }
  },

  selectNodeVariant: async (nodeId, idx) => {
    const node = get().activeNodes.find((n) => n.id === nodeId);
    if (!node || idx < 0 || idx >= node.variants.length) return;
    const updated = await repo.updateNode({ ...node, activeVariantIdx: idx });
    set({
      activeNodes: get().activeNodes.map((n) => (n.id === nodeId ? updated : n)),
    });
  },

  switchNodeSibling: async (nodeId, targetSiblingId) => {
    const node = get().activeNodes.find((n) => n.id === nodeId);
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!node || !book) return;
    await repo.switchActiveSibling(book.id, book.activeChapterId, node.parentId, targetSiblingId);
    await get().refreshActiveBookData();
    const siblings = getNodeBranchMeta(get().activeNodes, node);
    const idx = siblings.siblingIds.indexOf(targetSiblingId);
    get().showToast(`已切换时间线分支 ${idx >= 0 ? idx + 1 : 1}/${siblings.siblingCount}`);
  },

  editNodeText: async (nodeId, text) => {
    const node = get().activeNodes.find((n) => n.id === nodeId);
    if (!node || !text.trim()) return;
    const updated = await repo.updateVariant(nodeId, node.activeVariantIdx, {
      text: text.trim(),
    });
    set({
      activeNodes: get().activeNodes.map((n) => (n.id === nodeId ? updated : n)),
    });
    await get().refreshActiveBookData();
    get().showToast('段落已更新');
  },

  deleteNodeFromPath: async (nodeId) => {
    const { activeNodes, books, activeBookId } = get();
    const book = books.find((b) => b.id === activeBookId);
    const target = activeNodes.find((n) => n.id === nodeId);
    if (!book || !target) return;

    // Re-link parent -> target.activeChildId cleanly so story tree stays intact
    const nextChild = target.activeChildId;
    if (target.parentId) {
      const parent = activeNodes.find((n) => n.id === target.parentId);
      if (parent) {
        await repo.updateNode({ ...parent, activeChildId: nextChild });
      }
    } else {
      const updatedChapters = book.chapters.map((c) =>
        c.id === book.activeChapterId ? { ...c, rootNodeId: nextChild } : c
      );
      await repo.saveBook({ ...book, chapters: updatedChapters });
    }
    if (nextChild) {
      const child = activeNodes.find((n) => n.id === nextChild);
      if (child) {
        await repo.updateNode({ ...child, parentId: target.parentId });
      }
    }
    await get().refreshActiveBookData();
    get().showToast('已移除该段落');
  },

  rewindToNode: async (targetNodeId) => {
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!book) return;
    await repo.rewindToNode(book.id, book.activeChapterId, targetNodeId);
    await get().refreshActiveBookData();
    get().showToast('已回到这一段');
  },

  abortStream: () => {
    activeStreamAbort?.abort();
    activeStreamAbort = null;
  },

  clearStreamError: () => {
    set({ stream: { ...get().stream, error: null } });
  },

  clearChoices: async () => {
    const book = get().books.find((b) => b.id === get().activeBookId);
    if (!book) return;
    await get().updateBook({ ...book, currentChoices: [] });
  },

  generateChoices: async (silent = false) => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      if (!silent) get().showToast('请先在 API 连接池配置文本模型');
      return;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    set({ choicesLoading: true });
    try {
      const composed = composeNarrativePrompt({
        book,
        chapterTitle: ch?.title,
        activePath,
        previousChapterExcerpt,
        mountedAssets,
        memories: activeMemories,
        style,
        settings,
        task: { type: 'generate_choices' },
      });
      const raw = await completeText(api, composed.messages, {
        ...settings.params,
        maxTokens: 360,
        temp: 0.85,
      });
      const split = extractThinkingFromStream(raw, settings.engine.foldCoT);
      const parsedChoices = parseStandaloneChoices(split.visible);
      if (parsedChoices.length > 0) {
        const latestBook = get().books.find((b) => b.id === book.id) ?? book;
        await get().updateBook({ ...latestBook, currentChoices: parsedChoices });
      } else if (!silent) {
        get().showToast('未能生成剧情选项，请重试');
      }
    } catch (err) {
      if (!silent) {
        get().showToast(`生成选项失败：${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      set({ choicesLoading: false });
    }
  },

  generateDirectorInstruction: async () => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return null;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      get().showToast('请先在 API 连接池配置文本模型');
      return null;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    set({ directorDraftLoading: true });
    try {
      const composed = composeNarrativePrompt({
        book,
        chapterTitle: ch?.title,
        activePath,
        previousChapterExcerpt,
        mountedAssets,
        memories: activeMemories,
        style,
        settings,
        task: { type: 'suggest_instruction' },
      });
      const raw = await completeText(api, composed.messages, {
        ...settings.params,
        maxTokens: 280,
        temp: 0.88,
      });
      const split = extractThinkingFromStream(raw, settings.engine.foldCoT);
      const cleaned = split.visible
        .replace(/^(续写指令|导演指令|下一步走向|指令|建议)\s*[:：]\s*/i, '')
        .replace(/^[-*•\d.\s]+/, '')
        .replace(/^["'“「『]+|["'”」』]+$/g, '')
        .trim();
      if (!cleaned) {
        get().showToast('未能生成续写指令，请重试');
        return null;
      }
      return cleaned;
    } catch (err) {
      get().showToast(`生成续写指令失败：${err instanceof Error ? err.message : String(err)}`);
      return null;
    } finally {
      set({ directorDraftLoading: false });
    }
  },

  runContinue: async (directorInstruction, opts) => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;

    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      set({
        stream: {
          ...INITIAL_STREAM,
          error: '尚未配置文本模型 API，请先添加并选择可用的模型连接。',
          lastRetryPayload: { mode: 'continue', directorInstruction },
        },
      });
      return;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    let activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    let anchorNodeId: string | null =
      opts?.afterNodeId !== undefined
        ? opts.afterNodeId
        : activePath.length
          ? activePath[activePath.length - 1].id
          : null;

    // Clear old choices while generating the next turn
    if (book.currentChoices?.length) {
      await get().updateBook({ ...book, currentChoices: [] });
    }

    // Record user input directly into the shared StoryTree so Novel/Theater/Tavern stay unified
    const hasAppendedUser = Boolean(opts?.appendUserBubble && directorInstruction?.trim());
    if (hasAppendedUser && directorInstruction?.trim()) {
      const persona = settings.personas.find((p) => p.active) ?? settings.personas[0];
      const userTurnId = makeId('turn');
      const appendedUser = await repo.appendNodeToChapter({
        bookId: book.id,
        chapterId: book.activeChapterId,
        turnId: userTurnId,
        afterNodeId: anchorNodeId,
        text: directorInstruction.trim(),
        speaker: persona?.name || '我',
        charId: null,
        source: 'user',
      });
      anchorNodeId = appendedUser.node.id;
      await get().refreshActiveBookData();
      const refreshedBook = get().books.find((b) => b.id === book.id) ?? book;
      const refreshedCh = refreshedBook.chapters.find((c) => c.id === refreshedBook.activeChapterId);
      activePath = getActivePath(get().activeNodes, refreshedCh?.rootNodeId ?? null);
    }

    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: ch?.title,
      activePath,
      previousChapterExcerpt,
      mountedAssets,
      memories: activeMemories,
      style,
      settings,
      task: {
        type: 'continue',
        directorInstruction: hasAppendedUser ? undefined : directorInstruction,
        userAppended: hasAppendedUser,
        afterNodeId: anchorNodeId,
      },
    });

    activeStreamAbort?.abort();
    const controller = new AbortController();
    activeStreamAbort = controller;

    set({
      stream: {
        active: true,
        mode: 'continue',
        targetNodeId: anchorNodeId,
        visibleText: '',
        thinkingText: '',
        inThinking: false,
        error: null,
        lastRetryPayload: {
          mode: 'continue',
          directorInstruction: hasAppendedUser ? undefined : directorInstruction,
        },
      },
    });

    let rawAcc = '';
    let extraThinking = '';

    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: { ...settings.params, maxTokens: getEffectiveMaxTokens(settings) },
        isAdult: Boolean(settings.isAdult && book.adultMode !== false),
        signal: controller.signal,
        callbacks: {
          onThinkingDelta: (td) => {
            extraThinking += td;
            set((s) => ({
              stream: {
                ...s.stream,
                thinkingText: extraThinking,
                inThinking: s.stream.visibleText.length === 0,
              },
            }));
          },
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              stripImplicitTagsForDisplay(split.visible),
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            const combinedThinking = [extraThinking, split.thinking].filter(Boolean).join('\n');
            set((s) => ({
              stream: {
                ...s.stream,
                visibleText: cleaned,
                thinkingText: combinedThinking,
                inThinking: split.inThinking,
              },
            }));
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const { prose, choices } = extractChoicesFromOutput(split.visible);
      const regexed = applyRegexRules(
        prose,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      );
      const paragraphs = parseMultiParagraphOutput(regexed, mountedAssets);
      const combinedThinking = [extraThinking, split.thinking].filter(Boolean).join('\n') || undefined;

      if (!paragraphs.length) {
        throw new Error('模型未返回有效正文内容');
      }

      const turnId = makeId('turn');
      let tailId: string | null = anchorNodeId;
      for (let i = 0; i < paragraphs.length; i++) {
        const p = paragraphs[i];
        const appended = await repo.appendNodeToChapter({
          bookId: book.id,
          chapterId: book.activeChapterId,
          turnId,
          afterNodeId: tailId,
          text: p.text,
          speaker: p.speaker,
          charId: p.charId,
          mood: p.mood,
          rawThinking: i === 0 ? combinedThinking : undefined,
          source: 'ai',
        });
        tailId = appended.node.id;
      }

      await get().refreshActiveBookData();
      set({ stream: INITIAL_STREAM });

      // Persist extracted choices if autoChoices is ON; fallback silently if model omitted tag
      if (settings.engine.autoChoices) {
        if (choices.length > 0) {
          const latestBook = get().books.find((b) => b.id === book.id);
          if (latestBook) {
            await get().updateBook({ ...latestBook, currentChoices: choices });
          }
        } else {
          get().generateChoices(true).catch(() => {});
        }
      }

      // Optional background auto-summary every 6 paragraphs
      if (settings.engine.autoSummary && (activePath.length + paragraphs.length) % 6 === 0) {
        get().runAutoSummary(true).catch(() => {});
      }
    } catch (err) {
      if (controller.signal.aborted) {
        const partial = get().stream.visibleText.trim();
        if (partial.length >= 12) {
          const paragraphs = parseMultiParagraphOutput(partial, mountedAssets);
          const turnId = makeId('turn');
          let curTail = anchorNodeId;
          for (const p of paragraphs) {
            const res = await repo.appendNodeToChapter({
              bookId: book.id,
              chapterId: book.activeChapterId,
              turnId,
              afterNodeId: curTail,
              text: p.text,
              speaker: p.speaker,
              charId: p.charId,
              source: 'ai',
            });
            curTail = res.node.id;
          }
          await get().refreshActiveBookData();
          get().showToast('已中止并保留已生成段落');
        } else {
          get().showToast('已停止生成');
        }
        set({ stream: INITIAL_STREAM });
        return;
      }
      set((s) => ({
        stream: {
          ...s.stream,
          active: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      if (activeStreamAbort === controller) activeStreamAbort = null;
    }
  },

  runRewriteTurn: async (firstNodeId, lastNodeId) => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      set({
        stream: {
          ...INITIAL_STREAM,
          error: '尚未配置文本模型 API，请先添加可用连接后再重写。',
          lastRetryPayload: { mode: 'rewrite', targetNodeId: firstNodeId },
        },
      });
      return;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const startIdx = activePath.findIndex((n) => n.id === firstNodeId);
    const endIdx = activePath.findIndex((n) => n.id === lastNodeId);
    if (startIdx < 0 || endIdx < startIdx) return;

    const turnNodes = activePath.slice(startIdx, endIdx + 1);
    const originalTexts = turnNodes.map((n) => getActiveVariant(n).text);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: ch?.title,
      activePath,
      previousChapterExcerpt,
      mountedAssets,
      memories: activeMemories,
      style,
      settings,
      task: {
        type: 'rewrite_turn',
        firstNodeId,
        lastNodeId,
        originalTexts,
      },
    });

    activeStreamAbort?.abort();
    const controller = new AbortController();
    activeStreamAbort = controller;

    set({
      stream: {
        active: true,
        mode: 'rewrite',
        targetNodeId: firstNodeId,
        visibleText: '',
        thinkingText: '',
        inThinking: false,
        error: null,
        lastRetryPayload: { mode: 'rewrite', targetNodeId: firstNodeId },
      },
    });

    let rawAcc = '';
    let extraThinking = '';

    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: { ...settings.params, maxTokens: getEffectiveMaxTokens(settings) },
        isAdult: Boolean(settings.isAdult && book.adultMode !== false),
        signal: controller.signal,
        callbacks: {
          onThinkingDelta: (td) => {
            extraThinking += td;
          },
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              stripImplicitTagsForDisplay(split.visible),
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            set((s) => ({
              stream: {
                ...s.stream,
                visibleText: cleaned,
                thinkingText: [extraThinking, split.thinking].filter(Boolean).join('\n'),
                inThinking: split.inThinking,
              },
            }));
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const { prose } = extractChoicesFromOutput(split.visible);
      const regexed = applyRegexRules(
        prose,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      );
      const parsed = parseMultiParagraphOutput(regexed, mountedAssets);
      if (!parsed.length) throw new Error('模型未返回有效重写内容');

      const combinedThinking = [extraThinking, split.thinking].filter(Boolean).join('\n') || undefined;

      if (turnNodes.length === 1 && parsed.length === 1) {
        await repo.addVariant(firstNodeId, {
          text: parsed[0].text,
          speaker: parsed[0].speaker,
          charId: parsed[0].charId,
          mood: parsed[0].mood,
          rawThinking: combinedThinking,
          source: 'ai',
        });
      } else {
        await repo.rewriteTurnAsSiblingBranch({
          bookId: book.id,
          chapterId: book.activeChapterId,
          firstNodeId,
          lastNodeId,
          turnId: makeId('turn'),
          paragraphs: parsed.map((p, idx) => ({
            text: p.text,
            speaker: p.speaker,
            charId: p.charId,
            mood: p.mood,
            rawThinking: idx === 0 ? combinedThinking : undefined,
            source: 'ai',
          })),
        });
      }

      await get().refreshActiveBookData();
      set({ stream: INITIAL_STREAM });
      get().showToast('已重新生成该段剧情');
    } catch (err) {
      if (controller.signal.aborted) {
        set({ stream: INITIAL_STREAM });
        get().showToast('已停止重写');
        return;
      }
      set((s) => ({
        stream: {
          ...s.stream,
          active: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      if (activeStreamAbort === controller) activeStreamAbort = null;
    }
  },

  runRewriteNode: async (nodeId, instruction) => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      set({
        stream: {
          ...INITIAL_STREAM,
          error: '尚未配置文本模型 API，请先添加可用连接后再换写。',
          lastRetryPayload: { mode: 'rewrite', targetNodeId: nodeId },
        },
      });
      return;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: ch?.title,
      activePath,
      previousChapterExcerpt,
      mountedAssets,
      memories: activeMemories,
      style,
      settings,
      task: { type: 'rewrite', targetNodeId: nodeId, instruction },
    });

    activeStreamAbort?.abort();
    const controller = new AbortController();
    activeStreamAbort = controller;

    set({
      stream: {
        active: true,
        mode: 'rewrite',
        targetNodeId: nodeId,
        visibleText: '',
        thinkingText: '',
        inThinking: false,
        error: null,
        lastRetryPayload: { mode: 'rewrite', targetNodeId: nodeId },
      },
    });

    let rawAcc = '';
    let extraThinking = '';

    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: settings.params,
        isAdult: Boolean(settings.isAdult && book.adultMode !== false),
        signal: controller.signal,
        callbacks: {
          onThinkingDelta: (td) => {
            extraThinking += td;
          },
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              stripImplicitTagsForDisplay(split.visible),
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            set((s) => ({
              stream: {
                ...s.stream,
                visibleText: cleaned,
                thinkingText: [extraThinking, split.thinking].filter(Boolean).join('\n'),
                inThinking: split.inThinking,
              },
            }));
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const regexed = applyRegexRules(
        split.visible,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      );
      const parsed = parseMultiParagraphOutput(regexed, mountedAssets);
      const mergedText = parsed.map((p) => p.text).join('\n');
      if (!mergedText) throw new Error('模型未返回有效换写内容');

      const first = parsed[0];
      await repo.addVariant(nodeId, {
        text: mergedText,
        speaker: first?.speaker ?? null,
        charId: first?.charId ?? null,
        mood: first?.mood,
        rawThinking: [extraThinking, split.thinking].filter(Boolean).join('\n') || undefined,
        source: 'ai',
      });

      await get().refreshActiveBookData();
      set({ stream: INITIAL_STREAM });
      get().showToast(`已按「${style.name}」新增换写版本`);
    } catch (err) {
      if (controller.signal.aborted) {
        set({ stream: INITIAL_STREAM });
        get().showToast('已停止换写');
        return;
      }
      set((s) => ({
        stream: {
          ...s.stream,
          active: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      if (activeStreamAbort === controller) activeStreamAbort = null;
    }
  },

  runForkBranchNode: async (nodeId, instruction) => {
    const {
      settings,
      books,
      activeBookId,
      activeNodes,
      assets,
      activeMemories,
      previousChapterExcerpt,
    } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;
    const api = getEffectiveTextApi(settings, book);
    if (!api) {
      set({
        stream: {
          ...INITIAL_STREAM,
          error: '尚未配置文本模型 API，请先添加可用连接后再分叉剧情。',
          lastRetryPayload: { mode: 'branch', targetNodeId: nodeId },
        },
      });
      return;
    }

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style = getEffectiveStyle(settings, book);

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: ch?.title,
      activePath,
      previousChapterExcerpt,
      mountedAssets,
      memories: activeMemories,
      style,
      settings,
      task: { type: 'branch', targetNodeId: nodeId, instruction },
    });

    activeStreamAbort?.abort();
    const controller = new AbortController();
    activeStreamAbort = controller;

    set({
      stream: {
        active: true,
        mode: 'branch',
        targetNodeId: nodeId,
        visibleText: '',
        thinkingText: '',
        inThinking: false,
        error: null,
        lastRetryPayload: { mode: 'branch', targetNodeId: nodeId },
      },
    });

    let rawAcc = '';
    let extraThinking = '';

    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: {
          ...settings.params,
          maxTokens: getEffectiveMaxTokens(settings),
          temp: Math.min(1.4, settings.params.temp + 0.12),
        },
        isAdult: Boolean(settings.isAdult && book.adultMode !== false),
        signal: controller.signal,
        callbacks: {
          onThinkingDelta: (td) => {
            extraThinking += td;
          },
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              stripImplicitTagsForDisplay(split.visible),
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            set((s) => ({
              stream: {
                ...s.stream,
                visibleText: cleaned,
                thinkingText: [extraThinking, split.thinking].filter(Boolean).join('\n'),
                inThinking: split.inThinking,
              },
            }));
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const regexed = applyRegexRules(
        split.visible,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      );
      const paragraphs = parseMultiParagraphOutput(regexed, mountedAssets);
      if (!paragraphs.length) throw new Error('模型未返回有效分支剧情');

      const turnId = makeId('turn');
      const first = paragraphs[0];
      const forked = await repo.forkBranchAtNode(nodeId, {
        turnId,
        text: first.text,
        speaker: first.speaker,
        charId: first.charId,
        mood: first.mood,
        rawThinking: [extraThinking, split.thinking].filter(Boolean).join('\n') || undefined,
        source: 'ai',
      });

      let tailId = forked.node.id;
      for (let i = 1; i < paragraphs.length; i++) {
        const p = paragraphs[i];
        const next = await repo.appendNodeToChapter({
          bookId: book.id,
          chapterId: book.activeChapterId,
          turnId,
          afterNodeId: tailId,
          text: p.text,
          speaker: p.speaker,
          charId: p.charId,
          mood: p.mood,
          source: 'ai',
        });
        tailId = next.node.id;
      }

      await get().refreshActiveBookData();
      set({ stream: INITIAL_STREAM });
      get().showToast('已开辟平行时间线分支');
    } catch (err) {
      if (controller.signal.aborted) {
        set({ stream: INITIAL_STREAM });
        get().showToast('已停止分叉');
        return;
      }
      set((s) => ({
        stream: {
          ...s.stream,
          active: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      if (activeStreamAbort === controller) activeStreamAbort = null;
    }
  },

  retryLastStream: async () => {
    const payload = get().stream.lastRetryPayload;
    if (!payload) return;
    if (payload.mode === 'continue') {
      await get().runContinue(payload.directorInstruction);
    } else if (payload.mode === 'rewrite' && payload.targetNodeId) {
      await get().runRewriteNode(payload.targetNodeId);
    } else if (payload.mode === 'branch' && payload.targetNodeId) {
      await get().runForkBranchNode(payload.targetNodeId);
    }
  },

  generateNodeIllustration: async (nodeId) => {
    const { settings, books, activeBookId, activeNodes, assets } = get();
    const book = books.find((b) => b.id === activeBookId);
    const node = activeNodes.find((n) => n.id === nodeId);
    if (!book || !node) return;

    const imgApi =
      (book.imageApiId ? settings.imageApis.find((a) => a.id === book.imageApiId) : null) ??
      (settings.defaultImageApiId
        ? settings.imageApis.find((a) => a.id === settings.defaultImageApiId)
        : null) ??
      settings.imageApis[0] ??
      null;

    if (!imgApi) {
      set({
        illustrationError: {
          nodeId,
          message: '尚未配置生图模型 API，请先前往「API 连接池 → 生图模型」添加连接。',
        },
      });
      return;
    }

    const activeVariant = getActiveVariant(node);
    const style = getEffectiveStyle(settings, book);
    const mountedChars = assets.filter(
      (a) => a.type === 'character' && book.mountedAssetIds.includes(a.id)
    );
    const prompt = buildIllustrationPrompt({
      paragraphText: activeVariant.text,
      bookTitle: book.title,
      genre: book.genre,
      styleName: style.name,
      characters: mountedChars,
    });

    set({
      illustratingNodeId: nodeId,
      illustratingStage: '正在构思画面与构图…',
      illustrationError: null,
    });

    try {
      const result = await generateIllustration({
        api: imgApi,
        prompt,
        onStage: (stage) => set({ illustratingStage: stage }),
      });

      let blobId: string | undefined;
      if (result.blob) {
        blobId = await repo.putMediaBlob({
          mimeType: result.mimeType,
          blob: result.blob,
          prompt: result.prompt,
          modelName: imgApi.name,
        });
      }

      const updated = await repo.updateVariant(node.id, node.activeVariantIdx, {
        illustrationBlobId: blobId,
        illustrationUrl: result.remoteUrl,
        illustrationModel: imgApi.name,
        illustrationPrompt: result.prompt,
      });

      set({
        activeNodes: get().activeNodes.map((n) => (n.id === nodeId ? updated : n)),
        illustratingNodeId: null,
        illustratingStage: '',
      });
      get().showToast(`已生成氛围插画 · ${imgApi.name}`);
    } catch (err) {
      set({
        illustratingNodeId: null,
        illustratingStage: '',
        illustrationError: {
          nodeId,
          message: err instanceof Error ? err.message : String(err),
        },
      });
    }
  },

  enterTheater: (startIdx = 0) =>
    set({ theaterOpen: true, theaterIdx: startIdx, theaterAuto: false }),
  exitTheater: () => set({ theaterOpen: false, theaterAuto: false }),
  setTheaterIdx: (idx) => set({ theaterIdx: idx }),
  setTheaterAuto: (auto) => set({ theaterAuto: auto }),

  openTavern: (charId = null, quote = null) =>
    set({ tavernOpen: true, tavernCharId: charId, tavernQuote: quote }),
  closeTavern: () => set({ tavernOpen: false, tavernQuote: null }),

  compileTavernToStory: async (charId, messages) => {
    const { settings, books, activeBookId, activeNodes, assets, activeMemories } = get();
    const book = books.find((b) => b.id === activeBookId);
    if (!book) return;

    const charAsset =
      assets.find((a) => a.id === charId) ?? {
        id: charId,
        type: 'character' as const,
        name: '幕后角色',
        tag: '临时角色',
        bio: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

    const ch = book.chapters.find((c) => c.id === book.activeChapterId);
    const activePath = getActivePath(activeNodes, ch?.rootNodeId ?? null);
    const api = getEffectiveTextApi(settings, book);
    const style = getEffectiveStyle(settings, book);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));

    if (!api) {
      // Offline graceful compile fallback: directly convert dialogue transcript into clean novel paragraphs
      const tailId = activePath.length ? activePath[activePath.length - 1].id : null;
      const summary = messages
        .slice(-4)
        .map((m) => (m.role === 'ai' ? `「${m.text}」` : m.text))
        .join('\n');
      await repo.appendNodeToChapter({
        bookId: book.id,
        chapterId: book.activeChapterId,
        afterNodeId: tailId,
        text: summary || `与${charAsset.name}低语片刻，新的线索悄然浮现。`,
        speaker: charAsset.name,
        charId: assets.some((a) => a.id === charId) ? charId : null,
        source: 'tavern_compile',
      });
      await get().refreshActiveBookData();
      set({ tavernOpen: false });
      get().showToast('未配模型，已直接将对话摘录写入正文');
      return;
    }

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: ch?.title,
      activePath,
      mountedAssets,
      memories: activeMemories,
      style,
      settings,
      task: { type: 'tavern_compile', character: charAsset, tavernHistory: messages },
    });

    set({
      tavernOpen: false,
      stream: {
        active: true,
        mode: 'compile',
        targetNodeId: null,
        visibleText: '',
        thinkingText: '',
        inThinking: false,
        error: null,
        lastRetryPayload: null,
      },
    });

    let rawAcc = '';
    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: settings.params,
        isAdult: Boolean(settings.isAdult && book.adultMode !== false),
        callbacks: {
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              stripImplicitTagsForDisplay(split.visible),
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            set((s) => ({ stream: { ...s.stream, visibleText: cleaned } }));
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const regexed = applyRegexRules(
        split.visible,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      );
      const paragraphs = parseMultiParagraphOutput(regexed, mountedAssets);
      let tailId: string | null = activePath.length ? activePath[activePath.length - 1].id : null;
      for (const p of paragraphs) {
        const res = await repo.appendNodeToChapter({
          bookId: book.id,
          chapterId: book.activeChapterId,
          afterNodeId: tailId,
          text: p.text,
          speaker: p.speaker,
          charId: p.charId,
          mood: p.mood,
          source: 'tavern_compile',
        });
        tailId = res.node.id;
      }

      await get().refreshActiveBookData();
      set({ stream: INITIAL_STREAM });
      get().showToast('已一键成章并融入主线');

      if (book.tavernCompat.syncChatMemory && paragraphs.length) {
        const snippet = paragraphs[0].text.slice(0, 42);
        await get().addMemory(`酒馆回流（${charAsset.name}）：${snippet}…`, 'tavern_sync');
      }
    } catch (err) {
      set((s) => ({
        stream: {
          ...s.stream,
          active: false,
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  },

  exportBook: async (bookId, fmt, scope) => {
    const out = await repo.exportBookData(bookId, fmt, scope);
    await saveOrShareFile(out.filename, out.blob, out.mimeType);
    get().showToast(`已导出 ${out.filename}`);
  },

  exportFullBackup: async (includeMedia) => {
    const out = await repo.exportFullBackup({ includeMedia });
    await saveOrShareFile(out.filename, out.blob, out.mimeType);
    get().showToast(`已导出 ${out.filename}`);
  },

  restoreBackupFile: async (file) => {
    const res = await repo.restoreFullBackupFromFile(file);
    await get().bootstrap();
    set({ screen: 'home', importSheetOpen: false });
    get().showToast(`已恢复 ${res.booksCount} 本书与 ${res.assetsCount} 项资产`);
  },

  clearAllLocalData: async () => {
    await repo.clearAllData();
    await get().bootstrap();
    set({ screen: 'home', theaterOpen: false, tavernOpen: false });
    get().showToast('已清空所有本地数据');
  },
}));

export function getBookWordCount(stats: Record<string, BookStatSummary>, bookId: string): number {
  return stats[bookId]?.words ?? 0;
}

export function createQuickCharacterAsset(name: string, bio: string): Asset {
  const now = Date.now();
  return {
    id: makeId('c'),
    type: 'character',
    name: name.trim(),
    tag: '角色卡 · 自建',
    bio: bio.trim() || '自定义角色。',
    characterData: {
      spec: 'chara_card_v3',
      description: bio.trim(),
      personality: '',
      scenario: '',
      first_mes: '',
      mes_example: '',
      system_prompt: '',
      post_history_instructions: '',
      creator_notes: '',
    },
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Find any extracted worldbook assets linked to a character card
 * (supports explicit `embeddedWorldbookId`, `linkedCharId`, and legacy name-based matching).
 */
export function findEmbeddedWorldbooksForChar(charAsset: Asset, allAssets: Asset[]): Asset[] {
  if (charAsset.type !== 'character') return [];
  const legacyName = `${charAsset.name} · 内嵌世界书`;
  const seen = new Set<string>();
  const matched: Asset[] = [];

  for (const a of allAssets) {
    if (a.type !== 'worldbook') continue;
    const isLinked =
      (charAsset.embeddedWorldbookId && a.id === charAsset.embeddedWorldbookId) ||
      a.linkedCharId === charAsset.id ||
      a.name === legacyName;
    if (isLinked && !seen.has(a.id)) {
      seen.add(a.id);
      matched.push(a);
    }
  }
  return matched;
}

export function getCharEmbeddedLoreCount(charAsset: Asset, allAssets: Asset[]): number {
  const linked = findEmbeddedWorldbooksForChar(charAsset, allAssets);
  if (linked.length > 0) {
    return linked.reduce((sum, w) => sum + (w.worldbookData?.entries.length ?? 0), 0);
  }
  return charAsset.characterData?.character_book?.entries.length ?? 0;
}

