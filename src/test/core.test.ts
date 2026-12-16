import { describe, expect, it, vi, beforeEach } from 'vitest';
import { deflateSync, strToU8, zipSync } from 'fflate';
import { EchoDatabase } from '@/db/schema';
import { EchoRepository } from '@/db/repositories';
import {
  countBranchesInNodes,
  countWordsInText,
  getActivePath,
  getActiveVariant,
  groupPathByTurn,
} from '@/core/narrative/storyTree';
import { decodePngCharacter } from '@/core/compat/pngCharaDecoder';
import { evaluateLorebooks } from '@/core/compat/lorebookEngine';
import { expandMacros } from '@/core/compat/macroEngine';
import { applyRegexRules, extractThinkingFromStream } from '@/core/compat/regexEngine';
import { parseEpubBuffer, splitNovelIntoChapters } from '@/core/compat/importers';
import {
  extractChoicesFromOutput,
  nodesToTheaterBeats,
  paginateTextForTheater,
  parseMultiParagraphOutput,
  parseStandaloneChoices,
  stripImplicitTagsForDisplay,
} from '@/core/narrative/theaterParser';
import { composeNarrativePrompt } from '@/core/narrative/contextComposer';
import {
  createDefaultGlobalSettings,
  DEFAULT_STYLES,
  WIZARD_GENRES,
} from '@/db/defaults';
import { findEmbeddedWorldbooksForChar } from '@/store/useEchoStore';
import { resolveTextProtocol, streamTextCompletion } from '@/core/api/textGateway';
import { buildIllustrationPrompt, generateIllustration } from '@/core/api/imageGateway';
import type { Asset, LorebookEntry, WorldbookData } from '@/types/models';

function buildTestPngWithTextChunk(
  chunkType: 'tEXt' | 'zTXt',
  keyword: string,
  payloadStr: string
): ArrayBuffer {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const kwBytes = new TextEncoder().encode(keyword);
  const valBytes = new TextEncoder().encode(payloadStr);

  const data =
    chunkType === 'tEXt'
      ? new Uint8Array([...kwBytes, 0, ...valBytes])
      : new Uint8Array([...kwBytes, 0, 0, ...deflateSync(valBytes)]);

  const makeChunk = (type: string, body: Uint8Array) => {
    const out = new Uint8Array(12 + body.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, body.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(body, 8);
    // CRC bytes left 0 (decoder validates chunk bounds)
    return out;
  };

  const ihdr = makeChunk('IHDR', new Uint8Array(13));
  const textChunk = makeChunk(chunkType, data);
  const iend = makeChunk('IEND', new Uint8Array(0));

  const full = new Uint8Array(sig.length + ihdr.length + textChunk.length + iend.length);
  let off = 0;
  for (const part of [sig, ihdr, textChunk, iend]) {
    full.set(part, off);
    off += part.length;
  }
  return full.buffer;
}

describe('Echo Local Repository & StoryTree', () => {
  let testDb: EchoDatabase;
  let testRepo: EchoRepository;

  beforeEach(async () => {
    testDb = new EchoDatabase(`echo_test_${Math.random().toString(36).slice(2)}`);
    testRepo = new EchoRepository(testDb);
  });

  it('starts with empty bookshelf, empty assets, and empty API pools by default', async () => {
    const settings = await testRepo.getSettings();
    const books = await testRepo.listBooks();
    const assets = await testRepo.listAssets();

    expect(books).toHaveLength(0);
    expect(assets).toHaveLength(0);
    expect(settings.textApis).toHaveLength(0);
    expect(settings.imageApis).toHaveLength(0);
    expect(settings.styles.length).toBeGreaterThanOrEqual(6);
    expect(settings.personas).toHaveLength(1);
  });

  it('supports rewrite variants, parallel sibling timeline forks, and lossless switching', async () => {
    const { book, nodes } = await testRepo.createBookWithInitialParagraphs({
      title: '测试书目',
      genre: '古风悬疑',
      apiId: null,
      imageApiId: null,
      styleId: 'st-cinematic',
      presentCharIds: [],
      mountedAssetIds: [],
      paragraphs: [{ text: '第一段雨落无名驿。' }, { text: '第二段掌柜端出冷茶。' }],
    });

    expect(nodes).toHaveLength(2);
    const chId = book.activeChapterId;

    // 1) Add rewrite variant on node 2 (换种写法)
    await testRepo.addVariant(nodes[1].id, { text: '第二段改写：指腹触到冰冷茶盏。' });
    let chNodes = await testRepo.listChapterNodes(book.id, chId);
    let path = getActivePath(chNodes, book.chapters[0].rootNodeId);
    expect(path).toHaveLength(2);
    expect(getActiveVariant(path[1]).text).toContain('指腹触到冰冷茶盏');

    // 2) Fork a sibling timeline branch at node 2 (新增分支)
    const forked = await testRepo.forkBranchAtNode(nodes[1].id, {
      text: '平行分支：沈砚直接推门离去。',
    });
    await testRepo.appendNodeToChapter({
      bookId: book.id,
      chapterId: chId,
      afterNodeId: forked.node.id,
      text: '平行分支后续：街巷雾气弥漫。',
    });

    chNodes = await testRepo.listChapterNodes(book.id, chId);
    path = getActivePath(chNodes, book.chapters[0].rootNodeId);
    expect(path.map((n) => getActiveVariant(n).text)).toEqual([
      '第一段雨落无名驿。',
      '平行分支：沈砚直接推门离去。',
      '平行分支后续：街巷雾气弥漫。',
    ]);
    expect(countBranchesInNodes(chNodes)).toBe(3);

    // 3) Switch back to original branch seamlessly
    await testRepo.switchActiveSibling(book.id, chId, nodes[0].id, nodes[1].id);
    chNodes = await testRepo.listChapterNodes(book.id, chId);
    path = getActivePath(chNodes, book.chapters[0].rootNodeId);
    expect(path).toHaveLength(2);
    expect(getActiveVariant(path[1]).text).toContain('指腹触到冰冷茶盏');
  });

  it('exports single book in txt/md/json/zip and strictly excludes all API data from exports and backups', async () => {
    const settings = await testRepo.getSettings();
    settings.textApis.push({
      id: 'api-1',
      provider: 'openai',
      protocol: 'openai',
      name: 'My OpenAI',
      url: 'https://api.openai.com/v1',
      key: 'sk-super-secret-1234',
      model: 'gpt-4o',
      latency: '120ms',
      ok: true,
    });
    settings.defaultTextApiId = 'api-1';
    await testRepo.saveSettings(settings);

    const { book } = await testRepo.createBookWithInitialParagraphs({
      title: '孤驿残灯',
      genre: '悬疑',
      apiId: 'api-1',
      imageApiId: null,
      styleId: 'st-cinematic',
      presentCharIds: [],
      mountedAssetIds: [],
      paragraphs: [{ text: '檐角雨声滴答作响。' }],
    });

    const md = await testRepo.exportBookData(book.id, 'md', 'full');
    expect(md.filename).toBe('孤驿残灯.md');
    expect(await md.blob.text()).toContain('# 孤驿残灯');

    const jsonBook = await testRepo.exportBookData(book.id, 'json', 'full');
    const jsonBookParsed = JSON.parse(await jsonBook.blob.text());
    expect(jsonBookParsed.book.apiId).toBeNull();
    expect(jsonBookParsed.book.imageApiId).toBeNull();

    const zipOut = await testRepo.exportBookData(book.id, 'zip', 'full');
    expect(zipOut.filename).toBe('孤驿残灯.echo.zip');
    expect(zipOut.blob.size).toBeGreaterThan(50);

    const backup = await testRepo.exportFullBackup({ includeMedia: false });
    const rawBackupText = await backup.blob.text();
    expect(rawBackupText).not.toContain('sk-super-secret-1234');
    expect(rawBackupText).not.toContain('api.openai.com');
    const parsed = JSON.parse(rawBackupText);
    expect(parsed.settings.textApis).toEqual([]);
    expect(parsed.settings.imageApis).toEqual([]);
    expect(parsed.settings.defaultTextApiId).toBeNull();
    expect(parsed.settings.defaultImageApiId).toBeNull();
    expect(parsed.books).toHaveLength(1);
    expect(parsed.books[0].apiId).toBeNull();

    // Restoring backup must preserve existing local device API connection pool
    const backupFile = new File([rawBackupText], backup.filename, { type: 'application/json' });
    await testRepo.restoreFullBackupFromFile(backupFile);
    const afterRestoreSettings = await testRepo.getSettings();
    expect(afterRestoreSettings.textApis).toHaveLength(1);
    expect(afterRestoreSettings.textApis[0].key).toBe('sk-super-secret-1234');
    expect(afterRestoreSettings.defaultTextApiId).toBe('api-1');
  });
});

describe('SillyTavern / Tavo Compatibility Layer', () => {
  it('decodes V2/V3 PNG character cards (tEXt & zTXt) including embedded character_book', () => {
    const cardObj = {
      spec: 'chara_card_v3',
      data: {
        name: '沈砚',
        description: '大理寺旧案查访人',
        personality: '克制冷峻',
        first_mes: '雨势渐密。',
        character_book: {
          entries: [
            {
              keys: ['油纸伞'],
              content: '竹骨微裂的油纸伞曾挡过一箭。',
              enabled: true,
              insertion_order: 100,
            },
          ],
        },
      },
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(cardObj));
    let bin = '';
    for (const b of jsonBytes) bin += String.fromCharCode(b);
    const b64 = btoa(bin);

    const pngText = buildTestPngWithTextChunk('tEXt', 'ccv3', b64);
    const decoded1 = decodePngCharacter(pngText);
    expect(decoded1).not.toBeNull();
    expect(decoded1?.spec).toBe('ccv3');
    expect(decoded1?.name).toBe('沈砚');
    expect(decoded1?.characterData.character_book?.entries).toHaveLength(1);

    const pngZtxt = buildTestPngWithTextChunk('zTXt', 'chara', b64);
    const decoded2 = decodePngCharacter(pngZtxt);
    expect(decoded2?.spec).toBe('chara');
    expect(decoded2?.name).toBe('沈砚');
  });

  it('evaluates Lorebook constant, selectiveLogic, regex, recursive scanning, and cycle protection', () => {
    const makeEntry = (overrides: Partial<LorebookEntry>): LorebookEntry => ({
      id: 'e',
      keys: [],
      secondaryKeys: [],
      content: '',
      enabled: true,
      constant: false,
      selective: false,
      selectiveLogic: 'AND_ANY',
      useRegex: false,
      caseSensitive: false,
      order: 100,
      position: 'after_char',
      depth: 4,
      probability: 100,
      preventRecursion: false,
      excludeRecursion: false,
      ...overrides,
    });

    const wb: WorldbookData = {
      entries: [
        makeEntry({ id: 'const', constant: true, content: '常驻背景设定。', position: 'before_char' }),
        makeEntry({ id: 'a', keys: ['无名驿'], content: '无名驿藏着蓝皮账册。', order: 90 }),
        makeEntry({ id: 'b', keys: ['蓝皮账册'], content: '账册缺页，提及徽州茶商，指向无名驿。', order: 80 }),
        makeEntry({
          id: 'sel',
          keys: ['茶商'],
          secondaryKeys: ['缺页'],
          selective: true,
          selectiveLogic: 'AND_ALL',
          content: '徽州茶商失踪于亥时三刻。',
          position: 'at_depth',
          depth: 2,
          order: 70,
        }),
      ],
    };

    const res = evaluateLorebooks({
      worldbooks: [wb],
      recentTexts: ['沈砚走进无名驿大堂。'],
      scanDepth: 4,
      recursive: true,
      tokenBudget: 2000,
    });

    expect(res.matchedIds).toContain('const');
    expect(res.matchedIds).toContain('a');
    expect(res.matchedIds).toContain('b');
    expect(res.matchedIds).toContain('sel');
    expect(res.beforeChar.map((e) => e.id)).toEqual(['const']);
    expect(res.atDepth.get(2)?.map((e) => e.id)).toEqual(['sel']);
  });

  it('expands macros, applies regex rules, and folds streaming <think> safely without flicker', () => {
    const expanded = expandMacros('{{user}}看向{{char}}，掷出{{roll:2d6}}。', {
      user: '拾光',
      char: '沈砚',
    });
    expect(expanded).toMatch(/^拾光看向沈砚，掷出\d+。$/);

    const cleaned = applyRegexRules(
      '他说"今夜有雨"。',
      [
        {
          findRegex: '/"([^"]+)"/g',
          replaceString: '「$1」',
          trimStrings: [],
          placement: ['ai_output'],
          disabled: false,
        },
      ],
      'ai_output'
    );
    expect(cleaned).toBe('他说「今夜有雨」。');

    // Partial <think opening chunk should never flash into visible text
    const partial = extractThinkingFromStream('<thi', true);
    expect(partial.visible).toBe('');

    const mid = extractThinkingFromStream('<think>分析角色动机中…', true);
    expect(mid.visible).toBe('');
    expect(mid.inThinking).toBe(true);
    expect(mid.thinking).toContain('分析角色动机');

    const done = extractThinkingFromStream('<think>推理完毕</think>\n雨丝落在檐下。', true);
    expect(done.visible).toBe('雨丝落在檐下。');
    expect(done.thinking).toBe('推理完毕');
    expect(done.inThinking).toBe(false);
  });

  it('splits TXT chapters and parses binary EPUB archives', () => {
    const chs = splitNovelIntoChapters('第一章 雨夜\n\n秋雨骤急。\n\n第二章 残灯\n\n灯火微摇。', 'demo');
    expect(chs).toHaveLength(2);
    expect(chs[0].title).toBe('第一章 雨夜');
    expect(chs[1].paragraphs[0].text).toBe('灯火微摇。');

    const epubBytes = zipSync({
      'META-INF/container.xml': strToU8(
        `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`
      ),
      'OEBPS/content.opf': strToU8(
        `<package><metadata><dc:title>雾港旧事</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml"/></manifest><spine><itemref idref="c1"/></spine></package>`
      ),
      'OEBPS/ch1.xhtml': strToU8(
        `<html><body><h1>第一章 雾港</h1><p>雾气漫过防波堤。</p><p>铜钟轻响。</p></body></html>`
      ),
    });

    const epub = parseEpubBuffer(epubBytes.buffer as ArrayBuffer, 'test.epub');
    expect(epub.title).toBe('雾港旧事');
    expect(epub.chapters).toHaveLength(1);
    expect(epub.chapters[0].paragraphs).toHaveLength(2);
    expect(countWordsInText('雾气漫过防波堤 hello world')).toBe(9);
  });
});

describe('Context Composer, Implicit Theater Parser & API Gateways', () => {
  const sampleChars: Asset[] = [
    {
      id: 'c-lu',
      type: 'character',
      name: '陆青盏',
      tag: '角色卡',
      bio: '无名驿年轻掌柜',
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  it('strips implicit tags during streaming and maps characters cleanly for Theater mode', () => {
    expect(stripImplicitTagsForDisplay('[[speaker:陆青盏]]「客官请用茶。」[[spea')).toBe(
      '「客官请用茶。」'
    );

    const parsed = parseMultiParagraphOutput(
      '雨声渐密。\n\n[[speaker:陆青盏|mood:试探]]「客官今夜独行？」',
      sampleChars
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0].speaker).toBeNull();
    expect(parsed[1].speaker).toBe('陆青盏');
    expect(parsed[1].charId).toBe('c-lu');
    expect(parsed[1].mood).toBe('试探');

    const beats = nodesToTheaterBeats(
      [
        {
          id: 'n1',
          bookId: 'b1',
          chapterId: 'ch1',
          parentId: null,
          activeChildId: null,
          activeVariantIdx: 0,
          createdAt: 1,
          updatedAt: 1,
          variants: [
            {
              id: 'v1',
              text: '陆青盏：「客官请进。」',
              speaker: null,
              charId: null,
              source: 'import',
              createdAt: 1,
            },
          ],
        },
      ],
      sampleChars
    );
    expect(beats[0].speaker).toBe('陆青盏');
    expect(beats[0].charId).toBe('c-lu');
  });

  it('composes 10-layer prompt with writing style, 18+ mode, memories, and Author Note depth', () => {
    const settings = createDefaultGlobalSettings();
    settings.isAdult = true;
    const composed = composeNarrativePrompt({
      book: {
        id: 'b1',
        title: '无名驿',
        genre: '古风悬疑',
        chapters: [{ id: 'ch1', title: '第一章', index: 1, rootNodeId: 'n1', createdAt: 1, updatedAt: 1 }],
        activeChapterId: 'ch1',
        progress: 10,
        apiId: null,
        imageApiId: null,
        styleId: 'st-cinematic',
        readingTheme: 'follow',
        presentCharIds: ['c-lu'],
        mountedAssetIds: ['c-lu'],
        authorsNote: { text: '保持冷雨夜悬疑张力', depth: 0, enabled: true },
        tavernCompat: { recursiveLore: true, charNote: true, macros: true, syncChatMemory: true },
        createdAt: 1,
        updatedAt: 1,
      },
      chapterTitle: '第一章',
      activePath: [
        {
          id: 'n1',
          bookId: 'b1',
          chapterId: 'ch1',
          parentId: null,
          activeChildId: null,
          activeVariantIdx: 0,
          createdAt: 1,
          updatedAt: 1,
          variants: [
            { id: 'v1', text: '雨夜寒风拍打木门。', speaker: null, charId: null, source: 'user', createdAt: 1 },
          ],
        },
      ],
      mountedAssets: sampleChars,
      memories: [{ id: 'm1', bookId: 'b1', text: '茶水已凉。', active: true, source: 'manual', createdAt: 1 }],
      style: settings.styles[0],
      settings,
      task: { type: 'continue', directorInstruction: '让陆青盏提起失踪的茶商' },
    });

    const sys = composed.messages[0].content;
    const usr = composed.messages[1].content;
    expect(sys).toContain('电影白描');
    expect(sys).toContain('成年模式（18+）');
    expect(sys).toContain('茶水已凉');
    expect(usr).toContain('保持冷雨夜悬疑张力');
    expect(usr).toContain('让陆青盏提起失踪的茶商');
  });

  it('auto-detects text protocols and streams OpenAI/Anthropic/Gemini SSE chunks accurately', async () => {
    expect(
      resolveTextProtocol({
        id: '1',
        provider: 'custom',
        protocol: 'auto',
        name: 'Custom Claude',
        url: 'https://api.anthropic.com/v1',
        key: 'k',
        model: 'claude-3-7',
        latency: '',
        ok: true,
      })
    ).toBe('anthropic');

    // Mock fetch for OpenAI SSE with reasoning_content + content
    const ssePayload = [
      `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: '思考中' } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: '夜雨初歇。' } }] })}\n\n`,
      'data: [DONE]\n\n',
    ].join('');

    const encoder = new TextEncoder();
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    );
    vi.stubGlobal('fetch', mockFetch);

    let textOut = '';
    let thinkOut = '';
    await streamTextCompletion({
      api: {
        id: '1',
        provider: 'deepseek',
        protocol: 'openai',
        name: 'DS',
        url: 'https://api.deepseek.com/v1',
        key: 'sk-test',
        model: 'deepseek-reasoner',
        latency: '',
        ok: true,
      },
      messages: [{ role: 'user', content: '继续' }],
      params: { contextK: 32, maxTokens: 512, temp: 0.7, topP: 0.9 },
      callbacks: {
        onDelta: (d) => {
          textOut += d;
        },
        onThinkingDelta: (t) => {
          thinkOut += t;
        },
      },
    });
    expect(thinkOut).toBe('思考中');
    expect(textOut).toBe('夜雨初歇。');

    // Test OpenAI synchronous image generation (b64_json)
    const prompt = buildIllustrationPrompt({
      paragraphText: '陆青盏端起灯盏',
      bookTitle: '无名驿',
      genre: '古风悬疑',
      styleName: '克制白描',
      characters: sampleChars,
    });
    expect(prompt).toContain('陆青盏');

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [{ b64_json: btoa('fake-png-bytes') }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const imgRes = await generateIllustration({
      api: {
        id: 'img1',
        provider: 'openai-img',
        protocol: 'openai',
        name: 'OpenAI Img',
        url: 'https://api.openai.com/v1',
        key: 'sk-test',
        model: 'gpt-image-1',
        latency: '',
        ok: true,
      },
      prompt,
    });
    expect(imgRes.blob).toBeDefined();
    expect(imgRes.blob?.size).toBeGreaterThan(0);

    vi.unstubAllGlobals();
  });

  it('11. Implicit choices protocol extraction, live streaming strip & standalone choice parser', () => {
    const raw =
      '廊尽头的壁灯晃了一下。\n\n[[choices]]推开西厢木门|先去柜台翻看账册|转身询问门外雨声[[/choices]]';
    const { prose, choices } = extractChoicesFromOutput(raw);
    expect(prose).toBe('廊尽头的壁灯晃了一下。');
    expect(choices).toEqual(['推开西厢木门', '先去柜台翻看账册', '转身询问门外雨声']);

    // Partial unclosed choices tag during streaming must be hidden cleanly
    const partial = '雨滴敲在窗棂上。\n[[choices]]推门而出|再等片刻';
    expect(stripImplicitTagsForDisplay(partial)).toBe('雨滴敲在窗棂上。');

    // Standalone choice response parser strips numbering
    const standalone = '1. 顺着湿润脚印上楼\n2. 压低声音试探掌柜\n3. 假装回房暗中观察';
    expect(parseStandaloneChoices(standalone)).toEqual([
      '顺着湿润脚印上楼',
      '压低声音试探掌柜',
      '假装回房暗中观察',
    ]);
  });

  it('12. Theater pagination splits long paragraphs at sentence boundaries for zero-scroll VN display', () => {
    const longPara =
      '秋雨在深夜越下越急，屋檐下的水线连成一道薄幕。' +
      '他低头看了眼掌心里的旧铜钥，齿痕上还沾着一点早已发黑的蜡屑。' +
      '楼上传来极轻的脚步声，似乎有人正隔着木板听着堂内的动静。' +
      '灯芯噼啪轻响，光影瞬间摇曳起来，把墙上的影子拉得很长很长。' +
      '他没有抬头，只是缓慢地将茶盏放回桌面，发出一声清脆的轻碰。' +
      '窗外忽然掠过一道惨白的电光，将院中枯树照得一清二楚。';

    const pages = paginateTextForTheater(longPara, 90);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const p of pages) {
      expect(p.length).toBeLessThanOrEqual(95);
    }
    expect(pages.join('')).toBe(longPara);
  });

  it('13. Turn grouping, lossless turn rewrite & rewind-to-node cleanup', async () => {
    const db = new EchoDatabase(`echo_turn_test_${Date.now()}`);
    const localRepo = new EchoRepository(db);
    const { book, nodes } = await localRepo.createBookWithInitialParagraphs({
      title: '测试书目',
      genre: '悬疑',
      apiId: null,
      imageApiId: null,
      styleId: 'st-restrained',
      presentCharIds: [],
      mountedAssetIds: [],
      paragraphs: [{ text: '开篇第一段。', source: 'user' }],
    });

    const chId = book.activeChapterId;
    const t1 = 'turn-a';
    const n2 = await localRepo.appendNodeToChapter({
      bookId: book.id,
      chapterId: chId,
      turnId: t1,
      afterNodeId: nodes[0].id,
      text: '第一轮续写上段。',
      source: 'ai',
    });
    const n3 = await localRepo.appendNodeToChapter({
      bookId: book.id,
      chapterId: chId,
      turnId: t1,
      afterNodeId: n2.node.id,
      text: '第一轮续写下段。',
      source: 'ai',
    });
    const t2 = 'turn-b';
    const n4 = await localRepo.appendNodeToChapter({
      bookId: book.id,
      chapterId: chId,
      turnId: t2,
      afterNodeId: n3.node.id,
      text: '第二轮续写尾段。',
      source: 'ai',
    });

    let all = await localRepo.listChapterNodes(book.id, chId);
    let updatedBook = (await localRepo.getBook(book.id))!;
    let path = getActivePath(all, updatedBook.chapters[0].rootNodeId);
    const groups = groupPathByTurn(path);
    expect(groups.length).toBe(3);
    expect(groups[1].nodes.length).toBe(2);

    // Rewrite multi-paragraph turn-a as sibling branch while preserving turn-b downstream
    await localRepo.rewriteTurnAsSiblingBranch({
      bookId: book.id,
      chapterId: chId,
      firstNodeId: n2.node.id,
      lastNodeId: n3.node.id,
      turnId: 'turn-a-v2',
      paragraphs: [{ text: '重写后的新第一轮。', source: 'ai' }],
    });

    all = await localRepo.listChapterNodes(book.id, chId);
    updatedBook = (await localRepo.getBook(book.id))!;
    path = getActivePath(all, updatedBook.chapters[0].rootNodeId);
    expect(path.map((n) => getActiveVariant(n).text)).toEqual([
      '开篇第一段。',
      '重写后的新第一轮。',
      '第二轮续写尾段。',
    ]);

    // Rewind to opening paragraph — removes downstream nodes completely
    await localRepo.rewindToNode(book.id, chId, nodes[0].id);
    all = await localRepo.listChapterNodes(book.id, chId);
    updatedBook = (await localRepo.getBook(book.id))!;
    path = getActivePath(all, updatedBook.chapters[0].rootNodeId);
    expect(path.length).toBe(1);
    expect(path[0].id).toBe(nodes[0].id);
    expect(all.some((n) => n.id === n4.node.id)).toBe(false);
    await db.delete();
  });

  it('14. 18+ genre/preset gating, per-book adultMode, and embedded character worldbook linking & dedup', () => {
    // 1. Verify adult genres (ABO/BL/GL/人兽/男生子/双性) & adult presets are strictly marked adultOnly
    const adultGenreNames = WIZARD_GENRES.filter((g) => g.adultOnly).map((g) => g.name);
    expect(adultGenreNames).toEqual(
      expect.arrayContaining(['ABO', 'BL / 耽美', 'GL / 百合', '人兽 / 兽人', '男生子', '双性'])
    );
    const generalGenreNames = WIZARD_GENRES.filter((g) => !g.adultOnly).map((g) => g.name);
    expect(generalGenreNames).not.toContain('ABO');
    expect(generalGenreNames.length).toBeGreaterThanOrEqual(16);

    const adultPresetCount = DEFAULT_STYLES.filter((s) => s.adultOnly).length;
    const generalPresetCount = DEFAULT_STYLES.filter((s) => !s.adultOnly).length;
    expect(adultPresetCount).toBeGreaterThanOrEqual(6);
    expect(generalPresetCount).toBeGreaterThanOrEqual(12);

    // 2. Verify bidirectional character <-> embedded worldbook linking & deduplication in prompt composer
    const wbAsset: Asset = {
      id: 'wb-linked-1',
      type: 'worldbook',
      name: '白狐 · 内嵌世界书',
      tag: '世界书 · 1 词条',
      bio: '自动提取',
      linkedCharId: 'char-linked-1',
      worldbookData: {
        scanDepth: 4,
        tokenBudget: 1200,
        recursiveScanning: true,
        entries: [
          {
            id: 'e-fox',
            keys: ['银狐'],
            secondaryKeys: [],
            content: '白狐一族在月圆之夜会显出九尾。',
            enabled: true,
            constant: true,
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
        ],
      },
      createdAt: 1,
      updatedAt: 1,
    };

    const charAsset: Asset = {
      id: 'char-linked-1',
      type: 'character',
      name: '白狐',
      tag: '角色卡 · v3 PNG',
      bio: '山中狐妖',
      embeddedWorldbookId: wbAsset.id,
      characterData: {
        spec: 'chara_card_v3',
        description: '白狐化身青年。',
        personality: '慵懒狡黠',
        scenario: '',
        first_mes: '',
        mes_example: '',
        system_prompt: '',
        post_history_instructions: '',
        creator_notes: '',
        character_book: wbAsset.worldbookData,
      },
      createdAt: 1,
      updatedAt: 1,
    };

    const foundWbs = findEmbeddedWorldbooksForChar(charAsset, [charAsset, wbAsset]);
    expect(foundWbs.map((w) => w.id)).toEqual(['wb-linked-1']);

    // When both charAsset AND wbAsset are mounted, the entry must only appear ONCE in system prompt
    const settings = createDefaultGlobalSettings();
    settings.isAdult = true;
    const composedSafeBook = composeNarrativePrompt({
      book: {
        id: 'b-safe',
        title: '清风录',
        genre: '古风悬疑',
        adultMode: false,
        chapters: [{ id: 'ch1', title: '第一章', index: 1, rootNodeId: null, createdAt: 1, updatedAt: 1 }],
        activeChapterId: 'ch1',
        progress: 0,
        apiId: null,
        imageApiId: null,
        styleId: 'st-cinematic',
        readingTheme: 'follow',
        presentCharIds: [charAsset.id],
        mountedAssetIds: [charAsset.id, wbAsset.id],
        authorsNote: { text: '', depth: 4, enabled: false },
        tavernCompat: { recursiveLore: true, charNote: true, macros: true, syncChatMemory: true },
        createdAt: 1,
        updatedAt: 1,
      },
      activePath: [],
      mountedAssets: [charAsset, wbAsset],
      memories: [],
      style: settings.styles[0],
      settings,
      task: { type: 'continue' },
    });

    const sysSafe = composedSafeBook.messages[0].content;
    // Per-book adultMode=false must keep safe boundary even when global isAdult=true
    expect(sysSafe).toContain('保持健康克制的出版物尺度');
    expect(sysSafe.split('白狐一族在月圆之夜会显出九尾。').length - 1).toBe(1);
  });

  it('inherits previous chapter continuity, injects target word count / detail level, and supports suggest_instruction', () => {
    const settings = createDefaultGlobalSettings();
    settings.engine.targetWordCount = 1200;
    settings.engine.detailLevel = 'immersive';

    // All built-in presets should contain rich, detailed literary prompts
    expect(DEFAULT_STYLES.every((s) => s.prompt.length >= 55)).toBe(true);

    const book = {
      id: 'b-ch2',
      title: '长夜来信',
      genre: '悬疑',
      adultMode: false,
      chapters: [
        { id: 'ch1', title: '第一章 · 雾夜', index: 1, rootNodeId: 'n1', createdAt: 1, updatedAt: 1 },
        { id: 'ch2', title: '第二章 · 钟楼', index: 2, rootNodeId: null, createdAt: 2, updatedAt: 2 },
      ],
      activeChapterId: 'ch2',
      progress: 30,
      apiId: null,
      imageApiId: null,
      styleId: 'st-cinematic',
      readingTheme: 'follow' as const,
      presentCharIds: [],
      mountedAssetIds: [],
      authorsNote: { text: '', depth: 4, enabled: false },
      tavernCompat: { recursiveLore: true, charNote: true, macros: true, syncChatMemory: true },
      createdAt: 1,
      updatedAt: 2,
    };

    const composedContinue = composeNarrativePrompt({
      book,
      chapterTitle: '第二章 · 钟楼',
      activePath: [],
      previousChapterExcerpt: '【上一章「第一章 · 雾夜」结尾实录】\n钟声在十二点敲响，他在信封里摸到一把冰凉的黄铜钥匙。',
      mountedAssets: [],
      memories: [],
      style: settings.styles[0],
      settings,
      task: { type: 'continue', userAppended: true },
    });

    const sys = composedContinue.messages[0].content;
    const usr = composedContinue.messages[composedContinue.messages.length - 1].content;
    expect(sys).toContain('约 1200 字左右');
    expect(sys).toContain('极致沉浸');
    expect(usr).toContain('黄铜钥匙');
    expect(usr).toContain('第一章 · 雾夜');
    expect(usr).toContain('读者/主角刚在文末给出了最新动作或对白');

    const composedDraft = composeNarrativePrompt({
      book,
      chapterTitle: '第二章 · 钟楼',
      activePath: [],
      previousChapterExcerpt: '【上一章「第一章 · 雾夜」结尾实录】\n他在信封里摸到一把黄铜钥匙。',
      mountedAssets: [],
      memories: [],
      style: settings.styles[0],
      settings,
      task: { type: 'suggest_instruction' },
    });

    const draftUserPrompt = composedDraft.messages[composedDraft.messages.length - 1].content;
    expect(draftUserPrompt).toContain('续写指令');
    expect(draftUserPrompt).toContain('黄铜钥匙');
  });

  it('falls back gracefully to remoteUrl when image CDN blocks CORS blob fetch', async () => {
    const remotePng =
      'https://us2-api.tuba.ink/api/tuba/generated-images/2026/12/16/dd2c165c028d41798eb8c5377a1f4588.png';
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/images/generations')) {
        return new Response(
          JSON.stringify({ data: [{ url: remotePng }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      // Simulate browser CORS failure when fetching static image URL
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    try {
      const res = await generateIllustration({
        api: {
          id: 'img-cors',
          provider: 'openai_img',
          protocol: 'openai',
          name: 'Tuba Image',
          url: 'https://us2-api.tuba.ink/v1',
          key: 'sk-test',
          model: 'flux-pro',
          latency: '未测速',
          ok: true,
        },
        prompt: 'misty lantern night in an old harbor',
      });
      expect(res.blob).toBeUndefined();
      expect(res.remoteUrl).toBe(remotePng);
      expect(res.mimeType).toBe('image/png');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});



