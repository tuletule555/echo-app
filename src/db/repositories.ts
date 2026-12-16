import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { db, type EchoDatabase } from './schema';
import { createDefaultGlobalSettings, mergeBuiltinStyles } from './defaults';
import {
  addVariantToNode,
  countBranchesInNodes,
  countNodesWords,
  createNode,
  getActivePath,
  getActiveVariant,
  makeId,
} from '@/core/narrative/storyTree';
import type {
  Asset,
  Book,
  ChapterMeta,
  ExportFormat,
  ExportScope,
  GlobalSettings,
  MediaBlobRecord,
  MemoryEntry,
  NodeVariant,
  StoryNode,
  TavernSession,
  VariantSource,
} from '@/types/models';

export class EchoRepository {
  constructor(private readonly database: EchoDatabase = db) {}

  /* ------------------------------------------------------------------------
     SETTINGS
     ------------------------------------------------------------------------ */
  async getSettings(): Promise<GlobalSettings> {
    const existing = await this.database.settings.get('singleton');
    if (existing) {
      const defaults = createDefaultGlobalSettings();
      return {
        ...defaults,
        ...existing,
        params: { ...defaults.params, ...(existing.params || {}) },
        engine: { ...defaults.engine, ...(existing.engine || {}) },
        styles: mergeBuiltinStyles(existing.styles),
      };
    }
    const defaults = createDefaultGlobalSettings();
    await this.database.settings.put(defaults);
    return defaults;
  }

  async saveSettings(settings: GlobalSettings): Promise<void> {
    await this.database.settings.put({ ...settings, id: 'singleton' });
  }

  /* ------------------------------------------------------------------------
     MEDIA BLOBS
     ------------------------------------------------------------------------ */
  async putMediaBlob(record: Omit<MediaBlobRecord, 'id' | 'createdAt'> & { id?: string }): Promise<string> {
    const id = record.id ?? makeId('blob');
    await this.database.mediaBlobs.put({
      id,
      mimeType: record.mimeType,
      blob: record.blob,
      prompt: record.prompt,
      modelName: record.modelName,
      createdAt: Date.now(),
    });
    return id;
  }

  async getMediaBlob(id: string): Promise<MediaBlobRecord | undefined> {
    return this.database.mediaBlobs.get(id);
  }

  async deleteMediaBlob(id: string): Promise<void> {
    await this.database.mediaBlobs.delete(id);
  }

  /* ------------------------------------------------------------------------
     ASSETS
     ------------------------------------------------------------------------ */
  async listAssets(): Promise<Asset[]> {
    return this.database.assets.orderBy('updatedAt').reverse().toArray();
  }

  async saveAsset(asset: Asset): Promise<Asset> {
    const stamped = { ...asset, updatedAt: Date.now() };
    await this.database.assets.put(stamped);
    return stamped;
  }

  async deleteAsset(assetId: string): Promise<void> {
    const existing = await this.database.assets.get(assetId);
    await this.database.transaction(
      'rw',
      this.database.assets,
      this.database.books,
      this.database.mediaBlobs,
      async () => {
        if (existing?.avatarBlobId) {
          await this.database.mediaBlobs.delete(existing.avatarBlobId);
        }
        await this.database.assets.delete(assetId);
        const books = await this.database.books.toArray();
        for (const b of books) {
          const nextMounted = b.mountedAssetIds.filter((id) => id !== assetId);
          const nextPresent = b.presentCharIds.filter((id) => id !== assetId);
          if (
            nextMounted.length !== b.mountedAssetIds.length ||
            nextPresent.length !== b.presentCharIds.length
          ) {
            await this.database.books.put({
              ...b,
              mountedAssetIds: nextMounted,
              presentCharIds: nextPresent,
              updatedAt: Date.now(),
            });
          }
        }
      }
    );
  }

  /* ------------------------------------------------------------------------
     BOOKS & CHAPTERS
     ------------------------------------------------------------------------ */
  async listBooks(): Promise<Book[]> {
    return this.database.books.orderBy('updatedAt').reverse().toArray();
  }

  async getBook(bookId: string): Promise<Book | undefined> {
    return this.database.books.get(bookId);
  }

  async saveBook(book: Book): Promise<Book> {
    const stamped = { ...book, updatedAt: Date.now() };
    await this.database.books.put(stamped);
    return stamped;
  }

  async createBookWithInitialParagraphs(params: {
    title: string;
    genre: string;
    worldview?: string;
    adultMode?: boolean;
    chapterTitle?: string;
    apiId: string | null;
    imageApiId: string | null;
    styleId: string;
    presentCharIds: string[];
    mountedAssetIds: string[];
    paragraphs: Array<{
      text: string;
      speaker?: string | null;
      charId?: string | null;
      source?: VariantSource;
    }>;
    initialChapters?: Array<{
      title: string;
      paragraphs: Array<{
        text: string;
        speaker?: string | null;
        charId?: string | null;
        source?: VariantSource;
      }>;
    }>;
  }): Promise<{ book: Book; nodes: StoryNode[] }> {
    const now = Date.now();
    const bookId = makeId('book');
    const chapters: ChapterMeta[] = [];
    const allNodes: StoryNode[] = [];

    const chapterInputs =
      params.initialChapters && params.initialChapters.length > 0
        ? params.initialChapters
        : [{ title: params.chapterTitle || '第一章 · 序幕', paragraphs: params.paragraphs }];

    chapterInputs.forEach((chIn, chIdx) => {
      const chId = makeId('ch');
      let rootNodeId: string | null = null;
      let prevNode: StoryNode | null = null;

      for (const p of chIn.paragraphs) {
        if (!p.text.trim()) continue;
        const node = createNode({
          bookId,
          chapterId: chId,
          parentId: prevNode ? prevNode.id : null,
          text: p.text.trim(),
          speaker: p.speaker ?? null,
          charId: p.charId ?? null,
          source: p.source ?? 'import',
        });
        if (!rootNodeId) rootNodeId = node.id;
        if (prevNode) prevNode.activeChildId = node.id;
        allNodes.push(node);
        prevNode = node;
      }

      chapters.push({
        id: chId,
        title: chIn.title,
        index: chIdx + 1,
        rootNodeId,
        createdAt: now + chIdx,
        updatedAt: now + chIdx,
      });
    });

    const book: Book = {
      id: bookId,
      title: params.title,
      genre: params.genre,
      worldview: params.worldview,
      adultMode: params.adultMode ?? false,
      chapters,
      activeChapterId: chapters[0].id,
      progress: 5,
      apiId: params.apiId,
      imageApiId: params.imageApiId,
      styleId: params.styleId,
      readingTheme: 'follow',
      presentCharIds: params.presentCharIds,
      mountedAssetIds: Array.from(new Set([...params.mountedAssetIds, ...params.presentCharIds])),
      authorsNote: { text: '', depth: 4, enabled: true },
      tavernCompat: {
        recursiveLore: true,
        charNote: true,
        macros: true,
        syncChatMemory: true,
      },
      createdAt: now,
      updatedAt: now,
    };

    await this.database.transaction('rw', this.database.books, this.database.storyNodes, async () => {
      await this.database.books.put(book);
      if (allNodes.length) {
        await this.database.storyNodes.bulkPut(allNodes);
      }
    });

    return { book, nodes: allNodes };
  }

  async addChapter(bookId: string, title?: string): Promise<Book> {
    const book = await this.database.books.get(bookId);
    if (!book) throw new Error('Book not found');
    const now = Date.now();
    const nextIdx = book.chapters.length + 1;
    const ch: ChapterMeta = {
      id: makeId('ch'),
      title: title?.trim() || `第${nextIdx}章 · 未命名`,
      index: nextIdx,
      rootNodeId: null,
      createdAt: now,
      updatedAt: now,
    };
    const updated: Book = {
      ...book,
      chapters: [...book.chapters, ch],
      activeChapterId: ch.id,
      updatedAt: now,
    };
    await this.database.books.put(updated);
    return updated;
  }

  async deleteBook(bookId: string): Promise<void> {
    const nodes = await this.database.storyNodes.where('bookId').equals(bookId).toArray();
    const blobIds: string[] = [];
    for (const n of nodes) {
      for (const v of n.variants) {
        if (v.illustrationBlobId) blobIds.push(v.illustrationBlobId);
      }
    }
    await this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.storyNodes,
        this.database.memories,
        this.database.tavernSessions,
        this.database.mediaBlobs,
      ],
      async () => {
        await this.database.books.delete(bookId);
        await this.database.storyNodes.where('bookId').equals(bookId).delete();
        await this.database.memories.where('bookId').equals(bookId).delete();
        await this.database.tavernSessions.where('bookId').equals(bookId).delete();
        if (blobIds.length) {
          await this.database.mediaBlobs.bulkDelete(blobIds);
        }
      }
    );
  }

  /* ------------------------------------------------------------------------
     STORY NODES (TREE OPERATIONS)
     ------------------------------------------------------------------------ */
  async listBookNodes(bookId: string): Promise<StoryNode[]> {
    return this.database.storyNodes.where('bookId').equals(bookId).toArray();
  }

  async listChapterNodes(bookId: string, chapterId: string): Promise<StoryNode[]> {
    return this.database.storyNodes.where('[bookId+chapterId]').equals([bookId, chapterId]).toArray();
  }

  async appendNodeToChapter(params: {
    bookId: string;
    chapterId: string;
    turnId?: string;
    afterNodeId: string | null;
    text: string;
    speaker?: string | null;
    charId?: string | null;
    mood?: string;
    rawThinking?: string;
    source?: VariantSource;
  }): Promise<{ book: Book; node: StoryNode }> {
    const book = await this.database.books.get(params.bookId);
    if (!book) throw new Error('Book not found');

    const node = createNode({
      bookId: params.bookId,
      chapterId: params.chapterId,
      turnId: params.turnId,
      parentId: params.afterNodeId,
      text: params.text,
      speaker: params.speaker,
      charId: params.charId,
      mood: params.mood,
      rawThinking: params.rawThinking,
      source: params.source,
    });

    await this.database.transaction('rw', this.database.books, this.database.storyNodes, async () => {
      await this.database.storyNodes.put(node);

      if (params.afterNodeId) {
        const parent = await this.database.storyNodes.get(params.afterNodeId);
        if (parent) {
          await this.database.storyNodes.put({
            ...parent,
            activeChildId: node.id,
            updatedAt: Date.now(),
          });
        }
      } else {
        const chapters = book.chapters.map((c) =>
          c.id === params.chapterId ? { ...c, rootNodeId: node.id, updatedAt: Date.now() } : c
        );
        book.chapters = chapters;
      }

      book.updatedAt = Date.now();
      await this.database.books.put(book);
    });

    return { book, node };
  }

  /**
   * 换种写法: adds a new variant inside the same StoryNode without severing children.
   */
  async addVariant(
    nodeId: string,
    input: {
      text: string;
      speaker?: string | null;
      charId?: string | null;
      mood?: string;
      rawThinking?: string;
      source?: VariantSource;
    }
  ): Promise<StoryNode> {
    const node = await this.database.storyNodes.get(nodeId);
    if (!node) throw new Error('StoryNode not found');
    const updated = addVariantToNode(node, input);
    await this.database.storyNodes.put(updated);
    await this.database.books.update(node.bookId, { updatedAt: Date.now() });
    return updated;
  }

  /**
   * 新增分支: forks a sibling StoryNode under the target node's parentId,
   * creating an independent parallel downstream timeline.
   */
  async forkBranchAtNode(
    targetNodeId: string,
    input: {
      turnId?: string;
      text: string;
      speaker?: string | null;
      charId?: string | null;
      mood?: string;
      rawThinking?: string;
      source?: VariantSource;
    }
  ): Promise<{ book: Book; node: StoryNode }> {
    const target = await this.database.storyNodes.get(targetNodeId);
    if (!target) throw new Error('Target StoryNode not found');
    return this.appendNodeToChapter({
      bookId: target.bookId,
      chapterId: target.chapterId,
      afterNodeId: target.parentId,
      ...input,
    });
  }

  /**
   * Rewrite an entire generated turn as a lossless sibling branch starting at
   * `firstNode.parentId` while preserving downstream turns (`lastNode.activeChildId`).
   */
  async rewriteTurnAsSiblingBranch(params: {
    bookId: string;
    chapterId: string;
    firstNodeId: string;
    lastNodeId: string;
    turnId: string;
    paragraphs: Array<{
      text: string;
      speaker?: string | null;
      charId?: string | null;
      mood?: string;
      rawThinking?: string;
      source?: VariantSource;
    }>;
  }): Promise<void> {
    const first = await this.database.storyNodes.get(params.firstNodeId);
    const last = await this.database.storyNodes.get(params.lastNodeId);
    const book = await this.database.books.get(params.bookId);
    if (!first || !last || !book || !params.paragraphs.length) return;

    const downstreamChildId = last.activeChildId;
    const createdNodes: StoryNode[] = [];
    let parentId: string | null = first.parentId;

    for (const p of params.paragraphs) {
      const n = createNode({
        bookId: params.bookId,
        chapterId: params.chapterId,
        turnId: params.turnId,
        parentId,
        text: p.text,
        speaker: p.speaker,
        charId: p.charId,
        mood: p.mood,
        rawThinking: p.rawThinking,
        source: p.source ?? 'ai',
      });
      if (createdNodes.length > 0) {
        createdNodes[createdNodes.length - 1].activeChildId = n.id;
      }
      createdNodes.push(n);
      parentId = n.id;
    }

    const newHead = createdNodes[0];
    const newTail = createdNodes[createdNodes.length - 1];
    newTail.activeChildId = downstreamChildId;

    await this.database.transaction('rw', this.database.books, this.database.storyNodes, async () => {
      await this.database.storyNodes.bulkPut(createdNodes);
      if (first.parentId) {
        await this.database.storyNodes.update(first.parentId, {
          activeChildId: newHead.id,
          updatedAt: Date.now(),
        });
      } else {
        book.chapters = book.chapters.map((c) =>
          c.id === params.chapterId ? { ...c, rootNodeId: newHead.id, updatedAt: Date.now() } : c
        );
      }
      if (downstreamChildId) {
        await this.database.storyNodes.update(downstreamChildId, {
          parentId: newTail.id,
          updatedAt: Date.now(),
        });
      }
      book.updatedAt = Date.now();
      await this.database.books.put(book);
    });
  }

  /**
   * Rewind the chapter cleanly to `targetNodeId`, removing all descendant nodes
   * below `targetNodeId` so word counts, theater beats, and tavern history stay in sync.
   */
  async rewindToNode(bookId: string, chapterId: string, targetNodeId: string): Promise<void> {
    const chNodes = await this.listChapterNodes(bookId, chapterId);
    const toDelete = new Set<string>();
    const childrenByParent = new Map<string, string[]>();

    for (const n of chNodes) {
      if (n.parentId) {
        const arr = childrenByParent.get(n.parentId) ?? [];
        arr.push(n.id);
        childrenByParent.set(n.parentId, arr);
      }
    }

    const queue = [...(childrenByParent.get(targetNodeId) ?? [])];
    while (queue.length) {
      const id = queue.shift()!;
      if (toDelete.has(id)) continue;
      toDelete.add(id);
      for (const cid of childrenByParent.get(id) ?? []) {
        queue.push(cid);
      }
    }

    const blobIds: string[] = [];
    for (const n of chNodes) {
      if (!toDelete.has(n.id)) continue;
      for (const v of n.variants) {
        if (v.illustrationBlobId) blobIds.push(v.illustrationBlobId);
      }
    }

    await this.database.transaction(
      'rw',
      [this.database.books, this.database.storyNodes, this.database.mediaBlobs],
      async () => {
        if (toDelete.size) {
          await this.database.storyNodes.bulkDelete(Array.from(toDelete));
        }
        if (blobIds.length) {
          await this.database.mediaBlobs.bulkDelete(blobIds);
        }
        await this.database.storyNodes.update(targetNodeId, {
          activeChildId: null,
          updatedAt: Date.now(),
        });
        await this.database.books.update(bookId, {
          currentChoices: [],
          updatedAt: Date.now(),
        });
      }
    );
  }

  async updateNode(node: StoryNode): Promise<StoryNode> {
    const stamped = { ...node, updatedAt: Date.now() };
    await this.database.storyNodes.put(stamped);
    return stamped;
  }

  async updateVariant(
    nodeId: string,
    variantIdx: number,
    patch: Partial<NodeVariant>
  ): Promise<StoryNode> {
    const node = await this.database.storyNodes.get(nodeId);
    if (!node) throw new Error('StoryNode not found');
    const variants = node.variants.map((v, i) => (i === variantIdx ? { ...v, ...patch } : v));
    const updated = { ...node, variants, updatedAt: Date.now() };
    await this.database.storyNodes.put(updated);
    return updated;
  }

  async switchActiveSibling(
    bookId: string,
    chapterId: string,
    parentId: string | null,
    targetSiblingId: string
  ): Promise<void> {
    await this.database.transaction('rw', this.database.books, this.database.storyNodes, async () => {
      if (parentId) {
        await this.database.storyNodes.update(parentId, {
          activeChildId: targetSiblingId,
          updatedAt: Date.now(),
        });
      } else {
        const book = await this.database.books.get(bookId);
        if (book) {
          const chapters = book.chapters.map((c) =>
            c.id === chapterId ? { ...c, rootNodeId: targetSiblingId, updatedAt: Date.now() } : c
          );
          await this.database.books.put({ ...book, chapters, updatedAt: Date.now() });
        }
      }
    });
  }

  async getBookStats(book: Book): Promise<{ words: number; branches: number; excerpt: string }> {
    const allNodes = await this.listBookNodes(book.id);
    let words = 0;
    let excerpt = '';
    for (const ch of book.chapters) {
      const chNodes = allNodes.filter((n) => n.chapterId === ch.id);
      const path = getActivePath(chNodes, ch.rootNodeId);
      words += countNodesWords(path);
      if (!excerpt && path.length > 0) {
        excerpt = getActiveVariant(path[0])?.text ?? '';
      }
    }
    return {
      words,
      branches: countBranchesInNodes(allNodes),
      excerpt,
    };
  }

  /* ------------------------------------------------------------------------
     MEMORIES
     ------------------------------------------------------------------------ */
  async listMemories(bookId: string): Promise<MemoryEntry[]> {
    const rows = await this.database.memories.where('bookId').equals(bookId).toArray();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  }

  async addMemory(entry: Omit<MemoryEntry, 'id' | 'createdAt'>): Promise<MemoryEntry> {
    const row: MemoryEntry = {
      ...entry,
      id: makeId('mem'),
      createdAt: Date.now(),
    };
    await this.database.memories.put(row);
    return row;
  }

  async updateMemory(entry: MemoryEntry): Promise<void> {
    await this.database.memories.put(entry);
  }

  async deleteMemory(id: string): Promise<void> {
    await this.database.memories.delete(id);
  }

  /* ------------------------------------------------------------------------
     TAVERN SESSIONS
     ------------------------------------------------------------------------ */
  async getOrCreateTavernSession(
    bookId: string,
    charId: string,
    anchorChapterId: string,
    anchorNodeId: string | null,
    greeting?: string
  ): Promise<TavernSession> {
    const id = `${bookId}:${charId}`;
    const existing = await this.database.tavernSessions.get(id);
    if (existing) {
      if (existing.anchorChapterId !== anchorChapterId || existing.anchorNodeId !== anchorNodeId) {
        const updated = { ...existing, anchorChapterId, anchorNodeId, updatedAt: Date.now() };
        await this.database.tavernSessions.put(updated);
        return updated;
      }
      return existing;
    }
    const created: TavernSession = {
      id,
      bookId,
      charId,
      anchorChapterId,
      anchorNodeId,
      messages: greeting
        ? [{ id: makeId('tmsg'), role: 'ai', text: greeting, createdAt: Date.now() }]
        : [],
      updatedAt: Date.now(),
    };
    await this.database.tavernSessions.put(created);
    return created;
  }

  async saveTavernSession(session: TavernSession): Promise<void> {
    await this.database.tavernSessions.put({ ...session, updatedAt: Date.now() });
  }

  /* ------------------------------------------------------------------------
     SINGLE-BOOK & FULL-DATABASE EXPORT / RESTORE
     ------------------------------------------------------------------------ */
  async exportBookData(
    bookId: string,
    fmt: ExportFormat,
    scope: ExportScope
  ): Promise<{ filename: string; blob: Blob; mimeType: string }> {
    const book = await this.database.books.get(bookId);
    if (!book) throw new Error('Book not found');

    const allNodes = await this.listBookNodes(bookId);
    const memories = await this.listMemories(bookId);
    const mountedAssets = (await this.database.assets.toArray()).filter((a) =>
      book.mountedAssetIds.includes(a.id)
    );

    const safeName = book.title.replace(/[\\/:*?"<>|]/g, '_');

    const renderMarkdown = (): string => {
      let md = `# ${book.title}\n\n`;
      if (book.genre) md += `> 题材：${book.genre}\n\n`;
      for (const ch of book.chapters) {
        md += `## ${ch.title}\n\n`;
        const chNodes = allNodes.filter((n) => n.chapterId === ch.id);
        const path = getActivePath(chNodes, ch.rootNodeId);
        for (const node of path) {
          const active = getActiveVariant(node);
          md += `${active.speaker ? `**${active.speaker}**：` : ''}${active.text}\n\n`;
          if (scope !== 'main' && node.variants.length > 1) {
            node.variants.forEach((v, idx) => {
              if (idx !== node.activeVariantIdx) {
                md += `> [平行重写 ${idx + 1}] ${v.text}\n\n`;
              }
            });
          }
          if (scope !== 'main') {
            const siblings = chNodes.filter(
              (s) => s.parentId === node.parentId && s.id !== node.id
            );
            siblings.forEach((sib, sIdx) => {
              const sv = getActiveVariant(sib);
              md += `> [时间线分支 ${sIdx + 1}] ${sv.text}\n\n`;
            });
          }
        }
      }
      if (scope === 'full' && memories.length) {
        md += `---\n\n### 故事记忆\n\n`;
        memories.forEach((m) => {
          md += `- ${m.active ? '' : '(未启用) '}${m.text}\n`;
        });
        md += '\n';
      }
      return md;
    };

    const renderTxt = (): string => {
      let txt = `《${book.title}》\n\n`;
      for (const ch of book.chapters) {
        txt += `${ch.title}\n\n`;
        const chNodes = allNodes.filter((n) => n.chapterId === ch.id);
        const path = getActivePath(chNodes, ch.rootNodeId);
        for (const node of path) {
          const active = getActiveVariant(node);
          txt += `${active.speaker ? `${active.speaker}：` : ''}${active.text}\n\n`;
        }
      }
      return txt;
    };

    const buildJsonPayload = () => ({
      format: 'echo-tavern-v1',
      exportedAt: new Date().toISOString(),
      scope,
      book: {
        ...book,
        apiId: null,
        imageApiId: null,
      },
      nodes:
        scope === 'main'
          ? book.chapters.flatMap((ch) =>
              getActivePath(
                allNodes.filter((n) => n.chapterId === ch.id),
                ch.rootNodeId
              ).map((n) => ({ ...n, variants: [getActiveVariant(n)], activeVariantIdx: 0 }))
            )
          : allNodes,
      memories: scope === 'full' ? memories : undefined,
      mountedAssets: scope === 'full' ? mountedAssets : undefined,
    });

    if (fmt === 'txt') {
      const content = renderTxt();
      return {
        filename: `${safeName}.txt`,
        mimeType: 'text/plain;charset=utf-8',
        blob: new Blob([content], { type: 'text/plain;charset=utf-8' }),
      };
    }

    if (fmt === 'md') {
      const content = renderMarkdown();
      return {
        filename: `${safeName}.md`,
        mimeType: 'text/markdown;charset=utf-8',
        blob: new Blob([content], { type: 'text/markdown;charset=utf-8' }),
      };
    }

    if (fmt === 'json') {
      const content = JSON.stringify(buildJsonPayload(), null, 2);
      return {
        filename: `${safeName}.json`,
        mimeType: 'application/json;charset=utf-8',
        blob: new Blob([content], { type: 'application/json;charset=utf-8' }),
      };
    }

    // ZIP archive with JSON + Markdown + Media Blobs
    const files: Record<string, Uint8Array> = {
      'book.json': strToU8(JSON.stringify(buildJsonPayload(), null, 2)),
      [`${safeName}.md`]: strToU8(renderMarkdown()),
    };

    const blobIds = new Set<string>();
    for (const n of allNodes) {
      for (const v of n.variants) {
        if (v.illustrationBlobId) blobIds.add(v.illustrationBlobId);
      }
    }
    if (scope === 'full') {
      for (const a of mountedAssets) {
        if (a.avatarBlobId) blobIds.add(a.avatarBlobId);
      }
    }

    for (const bid of blobIds) {
      const rec = await this.database.mediaBlobs.get(bid);
      if (rec) {
        const ext = rec.mimeType.includes('png')
          ? 'png'
          : rec.mimeType.includes('webp')
            ? 'webp'
            : 'jpg';
        files[`media/${bid}.${ext}`] = new Uint8Array(await rec.blob.arrayBuffer());
      }
    }

    const zipped = zipSync(files, { level: 6 });
    const zipBytes = new Uint8Array(zipped);
    return {
      filename: `${safeName}.echo.zip`,
      mimeType: 'application/zip',
      blob: new Blob([zipBytes], { type: 'application/zip' }),
    };
  }

  async exportFullBackup(options: { includeMedia?: boolean } = {}): Promise<{
    filename: string;
    blob: Blob;
    mimeType: string;
  }> {
    const settings = await this.getSettings();
    // Never export any API configs, endpoints, keys, or default API references
    const safeSettings: GlobalSettings = {
      ...settings,
      textApis: [],
      imageApis: [],
      defaultTextApiId: null,
      defaultImageApiId: null,
    };

    const rawBooks = await this.database.books.toArray();
    const safeBooks: Book[] = rawBooks.map((b) => ({
      ...b,
      apiId: null,
      imageApiId: null,
    }));

    const payload = {
      format: 'echo-full-backup-v1',
      exportedAt: new Date().toISOString(),
      settings: safeSettings,
      books: safeBooks,
      storyNodes: await this.database.storyNodes.toArray(),
      memories: await this.database.memories.toArray(),
      tavernSessions: await this.database.tavernSessions.toArray(),
      assets: await this.database.assets.toArray(),
    };

    const stamp = new Date().toISOString().slice(0, 10);

    if (!options.includeMedia) {
      const json = JSON.stringify(payload, null, 2);
      return {
        filename: `echo-backup-${stamp}.json`,
        mimeType: 'application/json;charset=utf-8',
        blob: new Blob([json], { type: 'application/json;charset=utf-8' }),
      };
    }

    const files: Record<string, Uint8Array> = {
      'backup.json': strToU8(JSON.stringify(payload, null, 2)),
    };
    const blobs = await this.database.mediaBlobs.toArray();
    const blobManifest: Array<{
      id: string;
      mimeType: string;
      prompt?: string;
      modelName?: string;
      createdAt: number;
      file: string;
    }> = [];

    for (const rec of blobs) {
      const file = `media/${rec.id}.bin`;
      files[file] = new Uint8Array(await rec.blob.arrayBuffer());
      blobManifest.push({
        id: rec.id,
        mimeType: rec.mimeType,
        prompt: rec.prompt,
        modelName: rec.modelName,
        createdAt: rec.createdAt,
        file,
      });
    }
    files['media-manifest.json'] = strToU8(JSON.stringify(blobManifest, null, 2));

    const zipped = zipSync(files, { level: 6 });
    const zipBytes = new Uint8Array(zipped);
    return {
      filename: `echo-backup-${stamp}.echo.zip`,
      mimeType: 'application/zip',
      blob: new Blob([zipBytes], { type: 'application/zip' }),
    };
  }

  async restoreFullBackupFromFile(file: File): Promise<{ booksCount: number; assetsCount: number }> {
    let parsed: Record<string, unknown>;
    const restoredBlobs: MediaBlobRecord[] = [];

    if (file.name.toLowerCase().endsWith('.zip')) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const entries = unzipSync(buf);
      const backupRaw = entries['backup.json'];
      if (!backupRaw) throw new Error('ZIP 备份中缺少 backup.json');
      parsed = JSON.parse(strFromU8(backupRaw)) as Record<string, unknown>;
      const manifestRaw = entries['media-manifest.json'];
      if (manifestRaw) {
        const manifest = JSON.parse(strFromU8(manifestRaw)) as Array<{
          id: string;
          mimeType: string;
          prompt?: string;
          modelName?: string;
          createdAt: number;
          file: string;
        }>;
        for (const item of manifest) {
          const bin = entries[item.file];
          if (bin) {
            const bytes = new Uint8Array(bin);
            restoredBlobs.push({
              id: item.id,
              mimeType: item.mimeType,
              blob: new Blob([bytes], { type: item.mimeType }),
              prompt: item.prompt,
              modelName: item.modelName,
              createdAt: item.createdAt,
            });
          }
        }
      }
    } else {
      parsed = JSON.parse(await file.text()) as Record<string, unknown>;
    }

    if (!parsed || !Array.isArray(parsed.books)) {
      throw new Error('备份文件格式无效');
    }

    const currentSettings = await this.getSettings();
    const books = (parsed.books as Book[]).map((b) => ({
      ...b,
      apiId: null,
      imageApiId: null,
    }));
    const storyNodes = (Array.isArray(parsed.storyNodes) ? parsed.storyNodes : []) as StoryNode[];
    const memories = (Array.isArray(parsed.memories) ? parsed.memories : []) as MemoryEntry[];
    const tavernSessions = (
      Array.isArray(parsed.tavernSessions) ? parsed.tavernSessions : []
    ) as TavernSession[];
    const assets = (Array.isArray(parsed.assets) ? parsed.assets : []) as Asset[];
    const importedSettings =
      (parsed.settings as Partial<GlobalSettings> | undefined) ?? createDefaultGlobalSettings();
    const defaults = createDefaultGlobalSettings();

    // Preserve local device API connection pool when restoring a backup
    const mergedSettings: GlobalSettings = {
      ...defaults,
      ...importedSettings,
      id: 'singleton',
      engine: {
        ...defaults.engine,
        ...(importedSettings.engine ?? {}),
      },
      params: {
        ...defaults.params,
        ...(importedSettings.params ?? {}),
      },
      textApis: currentSettings.textApis,
      imageApis: currentSettings.imageApis,
      defaultTextApiId: currentSettings.defaultTextApiId,
      defaultImageApiId: currentSettings.defaultImageApiId,
    };

    await this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.storyNodes,
        this.database.memories,
        this.database.tavernSessions,
        this.database.assets,
        this.database.mediaBlobs,
        this.database.settings,
      ],
      async () => {
        await this.database.books.clear();
        await this.database.storyNodes.clear();
        await this.database.memories.clear();
        await this.database.tavernSessions.clear();
        await this.database.assets.clear();
        await this.database.mediaBlobs.clear();

        await this.database.settings.put(mergedSettings);
        if (books.length) await this.database.books.bulkPut(books);
        if (storyNodes.length) await this.database.storyNodes.bulkPut(storyNodes);
        if (memories.length) await this.database.memories.bulkPut(memories);
        if (tavernSessions.length) await this.database.tavernSessions.bulkPut(tavernSessions);
        if (assets.length) await this.database.assets.bulkPut(assets);
        if (restoredBlobs.length) await this.database.mediaBlobs.bulkPut(restoredBlobs);
      }
    );

    return { booksCount: books.length, assetsCount: assets.length };
  }

  async clearAllData(): Promise<void> {
    await this.database.transaction(
      'rw',
      [
        this.database.books,
        this.database.storyNodes,
        this.database.memories,
        this.database.tavernSessions,
        this.database.assets,
        this.database.mediaBlobs,
        this.database.settings,
      ],
      async () => {
        await this.database.books.clear();
        await this.database.storyNodes.clear();
        await this.database.memories.clear();
        await this.database.tavernSessions.clear();
        await this.database.assets.clear();
        await this.database.mediaBlobs.clear();
        await this.database.settings.put(createDefaultGlobalSettings());
      }
    );
  }
}

export const repo = new EchoRepository();

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Cross-platform file export:
 * - On Capacitor native iOS/Android: writes to Cache and opens native iOS Share Sheet.
 * - On Web / Safari PWA: triggers standard browser Blob download.
 */
export async function saveOrShareFile(filename: string, blob: Blob, mimeType: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const isText = mimeType.startsWith('text/') || mimeType.includes('json');
    const data = isText ? await blob.text() : await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: filename,
      data,
      directory: Directory.Cache,
      encoding: isText ? Encoding.UTF8 : undefined,
    });
    await Share.share({
      title: filename,
      url: written.uri,
      dialogTitle: `导出 ${filename}`,
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
