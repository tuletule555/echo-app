import React, { useEffect, useMemo, useState } from 'react';
import {
  findEmbeddedWorldbooksForChar,
  getCharEmbeddedLoreCount,
  useEchoStore,
} from '@/store/useEchoStore';
import { getReadingThemeMeta, READING_THEMES } from '@/db/defaults';
import { formatWordCount } from '@/core/narrative/storyTree';
import { StyleGrid } from '@/components/StyleGrid';
import { AvatarCircle } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import {
  IconApi,
  IconBook,
  IconChevron,
  IconExport,
  IconImage,
  IconMemory,
  IconPersona,
  IconRule,
  IconStyle,
  IconWorld,
} from '@/components/Icons';
import type { AssetType, ExportScope, ReadingThemeId, TavernCompatSettings } from '@/types/models';

type BookSubId =
  | null
  | 'model'
  | 'image-model'
  | 'preset'
  | 'reading-theme'
  | 'mount-character'
  | 'mount-worldbook'
  | 'mount-rule'
  | 'memory'
  | 'export';

export const BookSettingsScreen: React.FC = () => {
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const bookStats = useEchoStore((s) => s.bookStats);
  const assets = useEchoStore((s) => s.assets);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeMemories = useEchoStore((s) => s.activeMemories);

  const setScreen = useEchoStore((s) => s.setScreen);
  const setInSubTier = useEchoStore((s) => s.setInSubTier);
  const updateBook = useEchoStore((s) => s.updateBook);
  const deleteBook = useEchoStore((s) => s.deleteBook);
  const updateSettings = useEchoStore((s) => s.updateSettings);
  const setImportSheetOpen = useEchoStore((s) => s.setImportSheetOpen);
  const addMemory = useEchoStore((s) => s.addMemory);
  const toggleMemory = useEchoStore((s) => s.toggleMemory);
  const deleteMemory = useEchoStore((s) => s.deleteMemory);
  const runAutoSummary = useEchoStore((s) => s.runAutoSummary);
  const exportBook = useEchoStore((s) => s.exportBook);
  const openConfirm = useEchoStore((s) => s.openConfirm);
  const showToast = useEchoStore((s) => s.showToast);

  const [sub, setSub] = useState<BookSubId>(null);
  const [exportScope, setExportScope] = useState<ExportScope>('branches');
  const [addMemOpen, setAddMemOpen] = useState(false);
  const [newMemText, setNewMemText] = useState('');
  const [anDraft, setAnDraft] = useState('');
  const [summarizing, setSummarizing] = useState(false);

  useEffect(() => {
    setInSubTier(Boolean(sub));
    return () => setInSubTier(false);
  }, [sub, setInSubTier]);

  const generalPresets = useMemo(
    () => settings.styles.filter((s) => !s.adultOnly),
    [settings.styles]
  );
  const adultPresets = useMemo(
    () => (settings.isAdult ? settings.styles.filter((s) => Boolean(s.adultOnly)) : []),
    [settings.styles, settings.isAdult]
  );

  const book = books.find((b) => b.id === activeBookId);
  if (!book) return null;

  const activeTextApi =
    (book.apiId ? settings.textApis.find((a) => a.id === book.apiId) : null) ??
    (settings.defaultTextApiId
      ? settings.textApis.find((a) => a.id === settings.defaultTextApiId)
      : null) ??
    settings.textApis[0] ??
    null;

  const activeImgApi =
    (book.imageApiId ? settings.imageApis.find((a) => a.id === book.imageApiId) : null) ??
    (settings.defaultImageApiId
      ? settings.imageApis.find((a) => a.id === settings.defaultImageApiId)
      : null) ??
    settings.imageApis[0] ??
    null;

  const activeStyle =
    settings.styles.find((s) => s.id === book.styleId) ?? settings.styles[0];

  const rdMeta = getReadingThemeMeta(book.readingTheme);
  const stat = bookStats[book.id] ?? { words: 0, branches: 1, excerpt: '' };

  const countMounted = (type: AssetType) =>
    assets.filter((a) => a.type === type && book.mountedAssetIds.includes(a.id)).length;

  const mountedPresetCount = countMounted('preset');
  const presetSummary = `${activeStyle?.name || '电影白描'}${mountedPresetCount > 0 ? ` + ${mountedPresetCount} 套导入` : ''}`;

  const toggleMount = async (assetId: string, type: AssetType) => {
    const exists = book.mountedAssetIds.includes(assetId);
    let nextMounted = exists
      ? book.mountedAssetIds.filter((id) => id !== assetId)
      : [...book.mountedAssetIds, assetId];

    let linkedWbNames: string[] = [];
    if (type === 'character' && !exists) {
      // Auto-enable any embedded worldbook belonging to this character!
      const charAsset = assets.find((a) => a.id === assetId);
      if (charAsset) {
        const linked = findEmbeddedWorldbooksForChar(charAsset, assets);
        for (const wb of linked) {
          if (!nextMounted.includes(wb.id)) {
            nextMounted = [...nextMounted, wb.id];
            linkedWbNames.push(wb.name);
          }
        }
      }
    }

    const nextPresent =
      type === 'character'
        ? exists
          ? book.presentCharIds.filter((id) => id !== assetId)
          : Array.from(new Set([...book.presentCharIds, assetId]))
        : book.presentCharIds;

    await updateBook({ ...book, mountedAssetIds: nextMounted, presentCharIds: nextPresent });

    if (linkedWbNames.length > 0) {
      showToast(`已同步开启内嵌世界书：${linkedWbNames[0]}`);
    }
  };

  const openSub = (target: BookSubId) => {
    if (target === 'memory') setAnDraft(book.authorsNote.text);
    setSub(target);
  };

  const row = (
    icon: React.ReactNode,
    title: string,
    value: string,
    target: BookSubId
  ) => (
    <button onClick={() => openSub(target)} className="set-row">
      <span className="set-icon">{icon}</span>
      <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
        {title}
      </span>
      <span
        style={{
          fontSize: 12,
          color: 'var(--ink-muted)',
          maxWidth: 146,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value}
      </span>
      <IconChevron />
    </button>
  );

  const subTitleMap: Record<Exclude<BookSubId, null>, string> = {
    model: '驱动模型',
    'image-model': '生图模型',
    preset: '写作预设',
    'reading-theme': '阅读页面主题',
    'mount-character': '角色卡',
    'mount-worldbook': '世界书',
    'mount-rule': '叙事规则 / 正则',
    memory: '故事记忆与选项',
    export: '导出本书',
  };

  const activeMemCount = activeMemories.filter((m) => m.active).length;
  const importedPresets = assets.filter((a) => a.type === 'preset');

  return (
    <section className="tier-screen">
      {/* Level 1 */}
      <div
        className={`tier-l1 no-scroll ${sub ? 'pushed' : ''}`}
        style={{ paddingBottom: 'calc(44px + var(--safe-bottom))' }}
      >
        <div className="hero-band" style={{ paddingBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button onClick={() => setScreen('reader')} className="back-pill tactile">
              ← 返回正文
            </button>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--hero-title)' }}>
              本书设置
            </span>
            <span style={{ width: 78 }} />
          </div>
          <div
            style={{
              marginTop: 11,
              fontSize: 12,
              fontWeight: 500,
              color: 'var(--ink)',
              opacity: 0.78,
              paddingLeft: 2,
            }}
          >
            《{book.title}》 · 仅对当前书目生效
          </div>
        </div>

        <div
          style={{
            padding: '10px 18px 0',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div>
            <div className="set-group-title">引擎与外观</div>
            <div className="glass-card" style={{ overflow: 'hidden' }}>
              {row(<IconApi />, '驱动模型', activeTextApi ? activeTextApi.name : '未配置', 'model')}
              {row(<IconImage />, '生图模型', activeImgApi ? activeImgApi.name : '未配置', 'image-model')}
              {row(<IconStyle />, '写作预设', presetSummary, 'preset')}
              {row(<IconBook />, '阅读页面主题', rdMeta.name, 'reading-theme')}
            </div>
          </div>

          {settings.isAdult && (
            <div
              className="glass-card"
              style={{
                padding: '13px 15px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>本书开启成人向描写 (18+)</div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                  {book.adultMode !== false
                    ? '已开启：允许本书展开成人向感官与亲密剧情'
                    : '已关闭：本书保持克制全年龄尺度'}
                </div>
              </div>
              <div
                onClick={async () => {
                  const nextAdult = !(book.adultMode !== false);
                  await updateBook({ ...book, adultMode: nextAdult });
                  showToast(nextAdult ? '已开启本书成人向模式' : '已关闭本书成人向模式');
                }}
                className={`switch ${book.adultMode !== false ? 'active' : ''}`}
              />
            </div>
          )}

          <div>
            <div className="set-group-title">本书挂载资产</div>
            <div className="glass-card" style={{ overflow: 'hidden' }}>
              {row(<IconPersona />, '角色卡', `${countMounted('character')} 个已挂载`, 'mount-character')}
              {row(<IconWorld />, '世界书', `${countMounted('worldbook')} 本已挂载`, 'mount-worldbook')}
              {row(<IconRule />, '叙事规则 / 正则', `${countMounted('rule')} 条已挂载`, 'mount-rule')}
            </div>
          </div>

          <div>
            <div className="set-group-title">记忆与导出</div>
            <div className="glass-card" style={{ overflow: 'hidden' }}>
              {row(<IconMemory />, '故事记忆与选项', `${activeMemCount} 条记忆`, 'memory')}
              {row(<IconExport />, '导出本书', 'TXT / MD / JSON / ZIP', 'export')}
            </div>
          </div>

          <button
            onClick={() =>
              openConfirm({
                title: '删除本书',
                message: `确定永久删除《${book.title}》及其所有章节、平行分支与插画？`,
                okLabel: '删除本书',
                danger: true,
                onConfirm: () => deleteBook(book.id),
              })
            }
            className="btn-glass tactile"
            style={{ height: 42, fontSize: 13, color: 'var(--danger)' }}
          >
            删除本书
          </button>
        </div>
      </div>

      {/* Level 2 */}
      <div className={`tier-l2 ${sub ? 'open' : ''}`}>
        <div className="sub-header">
          <button
            onClick={() => setSub(null)}
            className="back-pill tactile"
            style={{ height: 30, padding: '0 10px' }}
          >
            ‹ 本书设置
          </button>
          <span style={{ fontSize: 14.5, fontWeight: 600 }}>
            {sub ? subTitleMap[sub] : ''}
          </span>
          <div style={{ minWidth: 68, textAlign: 'right' }}>
            {(sub?.startsWith('mount-') || sub === 'preset') && (
              <button
                onClick={() => setImportSheetOpen(true)}
                style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}
              >
                + 导入
              </button>
            )}
            {sub === 'memory' && (
              <button
                onClick={() => setAddMemOpen(true)}
                style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}
              >
                + 记忆
              </button>
            )}
          </div>
        </div>

        <div
          className="no-scroll"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 18px calc(44px + var(--safe-bottom))',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {sub === 'model' && (
            <>
              {settings.textApis.length === 0 ? (
                <div className="glass-card" style={{ padding: 18, textAlign: 'center' }}>
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginBottom: 12 }}>
                    连接池中还没有文本模型 API
                  </div>
                  <button
                    onClick={() => setScreen('settings', { settingsSub: 'api' })}
                    className="btn-primary tactile"
                    style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
                  >
                    前往 API 连接池添加 →
                  </button>
                </div>
              ) : (
                <div className="glass-card" style={{ overflow: 'hidden' }}>
                  {settings.textApis.map((api) => {
                    const on = activeTextApi?.id === api.id;
                    return (
                      <button
                        key={api.id}
                        onClick={async () => {
                          await updateBook({ ...book, apiId: api.id });
                          setSub(null);
                          showToast(`驱动模型：${api.name}`);
                        }}
                        className="set-row"
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
                              {api.name}
                            </span>
                            {api.id === settings.defaultTextApiId && (
                              <span className="badge-default">全局默认</span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {api.model} · {api.latency}
                          </div>
                        </div>
                        {on && (
                          <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>
                            ✓
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {sub === 'image-model' && (
            <>
              {settings.imageApis.length === 0 ? (
                <div className="glass-card" style={{ padding: 18, textAlign: 'center' }}>
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginBottom: 12 }}>
                    连接池中还没有生图模型 API
                  </div>
                  <button
                    onClick={() => setScreen('settings', { settingsSub: 'api' })}
                    className="btn-primary tactile"
                    style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
                  >
                    前往 API 连接池添加 →
                  </button>
                </div>
              ) : (
                <div className="glass-card" style={{ overflow: 'hidden' }}>
                  {settings.imageApis.map((api) => {
                    const on = activeImgApi?.id === api.id;
                    return (
                      <button
                        key={api.id}
                        onClick={async () => {
                          await updateBook({ ...book, imageApiId: api.id });
                          setSub(null);
                          showToast(`生图模型：${api.name}`);
                        }}
                        className="set-row"
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
                              {api.name}
                            </span>
                            {api.id === settings.defaultImageApiId && (
                              <span className="badge-default">全局默认</span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {api.model} · {api.latency}
                          </div>
                        </div>
                        {on && (
                          <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>
                            ✓
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Unified Writing Presets (Built-in detailed presets + Imported JSON presets) */}
          {sub === 'preset' && (
            <>
              {importedPresets.length > 0 && (
                <div>
                  <div className="set-group-title">已导入 / 自定义写作预设（可叠加）</div>
                  <div className="glass-card" style={{ overflow: 'hidden' }}>
                    {importedPresets.map((a) => {
                      const on = book.mountedAssetIds.includes(a.id);
                      return (
                        <div key={a.id} className="set-row" style={{ cursor: 'default' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
                              {a.name}
                            </div>
                            <div
                              className="clamp-2"
                              style={{
                                fontSize: 11,
                                color: 'var(--ink-muted)',
                                marginTop: 2,
                                lineHeight: 1.45,
                              }}
                            >
                              {a.tag} · {a.bio}
                            </div>
                          </div>
                          <div
                            onClick={() => toggleMount(a.id, 'preset')}
                            className={`switch ${on ? 'active' : ''}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="set-group-title">内置精细写作预设</div>
                <StyleGrid
                  styles={generalPresets}
                  activeId={book.styleId}
                  onSelect={async (id) => {
                    await updateBook({ ...book, styleId: id });
                    const found = settings.styles.find((s) => s.id === id);
                    showToast(`本书写作预设：${found?.name ?? ''}`);
                  }}
                />
              </div>

              {settings.isAdult && adultPresets.length > 0 && (
                <div>
                  <div className="set-group-title" style={{ color: 'var(--accent)' }}>
                    成人向写作预设 (18+)
                  </div>
                  <StyleGrid
                    styles={adultPresets}
                    activeId={book.styleId}
                    onSelect={async (id) => {
                      await updateBook({ ...book, styleId: id, adultMode: true });
                      const found = settings.styles.find((s) => s.id === id);
                      showToast(`本书写作预设：${found?.name ?? ''}`);
                    }}
                  />
                </div>
              )}
            </>
          )}

          {sub === 'reading-theme' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {READING_THEMES.map((rt) => {
                  const on = book.readingTheme === rt.id;
                  return (
                    <button
                      key={rt.id}
                      onClick={async () => {
                        await updateBook({ ...book, readingTheme: rt.id as ReadingThemeId });
                        setSub(null);
                        showToast(`阅读主题：${rt.name}`);
                      }}
                      className="tactile"
                      style={{
                        padding: 13,
                        borderRadius: 16,
                        textAlign: 'left',
                        background: rt.bg,
                        color: rt.ink,
                        border: on
                          ? '1.5px solid var(--accent)'
                          : '0.75px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 5,
                        }}
                      >
                        <span className="serif" style={{ fontSize: 14, fontWeight: 600 }}>
                          {rt.name}
                        </span>
                        {on && (
                          <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                            ✓
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, opacity: 0.75, lineHeight: 1.45 }}>{rt.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="glass-card" style={{ padding: '14px 15px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: 'var(--ink-muted)' }}>正文字号</span>
                  <span style={{ fontWeight: 600 }}>{settings.fontSize}px</span>
                </div>
                <input
                  type="range"
                  className="glass-range"
                  min={14}
                  max={22}
                  step={0.5}
                  value={settings.fontSize}
                  onChange={(e) =>
                    updateSettings((s) => ({ ...s, fontSize: Number(e.target.value) }))
                  }
                />
              </div>
            </>
          )}

          {sub?.startsWith('mount-') && (() => {
            const type = sub.replace('mount-', '') as AssetType;
            const list = assets.filter((a) => a.type === type);
            if (list.length === 0) {
              return (
                <div className="glass-card" style={{ padding: 20, textAlign: 'center' }}>
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)', marginBottom: 12 }}>
                    资产库中还没有此类资产
                  </div>
                  <button
                    onClick={() => setImportSheetOpen(true)}
                    className="btn-primary tactile"
                    style={{ height: 34, padding: '0 15px', fontSize: 12 }}
                  >
                    + 导入资产
                  </button>
                </div>
              );
            }
            return (
              <div className="glass-card" style={{ overflow: 'hidden' }}>
                {list.map((a) => {
                  const on = book.mountedAssetIds.includes(a.id);
                  const loreCount =
                    a.type === 'character' ? getCharEmbeddedLoreCount(a, assets) : 0;
                  return (
                    <div key={a.id} className="set-row" style={{ cursor: 'default' }}>
                      {a.type === 'character' && <AvatarCircle asset={a} size={32} />}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
                            {a.name}
                          </span>
                          {loreCount > 0 && (
                            <span className="badge-default">含世界书 · {loreCount} 词条</span>
                          )}
                        </div>
                        <div
                          className="clamp-2"
                          style={{
                            fontSize: 11,
                            color: 'var(--ink-muted)',
                            marginTop: 2,
                            lineHeight: 1.45,
                          }}
                        >
                          {a.tag} · {a.bio}
                        </div>
                      </div>
                      <div
                        onClick={() => toggleMount(a.id, type)}
                        className={`switch ${on ? 'active' : ''}`}
                      />
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {sub === 'memory' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span className="set-group-title" style={{ paddingBottom: 0 }}>
                  剧情长期记忆 (Auto-Summary)
                </span>
                <button
                  disabled={summarizing}
                  onClick={async () => {
                    setSummarizing(true);
                    await runAutoSummary(false);
                    setSummarizing(false);
                  }}
                  style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}
                >
                  {summarizing ? '正在提炼…' : 'AI 提炼本章线索'}
                </button>
              </div>

              <div className="glass-card" style={{ overflow: 'hidden' }}>
                {activeMemories.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12, color: 'var(--ink-muted)', textAlign: 'center' }}>
                    暂无记忆条目，可手动点右上角「+ 记忆」或用 AI 自动提炼。
                  </div>
                ) : (
                  activeMemories.map((m) => (
                    <div
                      key={m.id}
                      className="set-row"
                      style={{ cursor: 'default', alignItems: 'flex-start' }}
                    >
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 12.5,
                            lineHeight: 1.55,
                            color: m.active ? 'var(--ink)' : 'var(--ink-faint)',
                          }}
                        >
                          {m.text}
                        </div>
                        <button
                          onClick={() => deleteMemory(m.id)}
                          style={{ fontSize: 10.5, color: 'var(--danger)', marginTop: 4 }}
                        >
                          删除
                        </button>
                      </div>
                      <div
                        onClick={() => toggleMemory(m.id)}
                        className={`switch ${m.active ? 'active' : ''}`}
                      />
                    </div>
                  ))
                )}
              </div>

              <div className="set-group-title" style={{ paddingTop: 4, paddingBottom: 0 }}>
                作者注释 (Author&apos;s Note)
              </div>
              <div
                className="glass-card"
                style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <textarea
                  className="field"
                  rows={3}
                  placeholder="例如：保持冷雨夜的克制悬疑氛围，每段埋藏细节伏笔…"
                  value={anDraft}
                  onChange={(e) => setAnDraft(e.target.value)}
                />
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      marginBottom: 6,
                    }}
                  >
                    <span style={{ color: 'var(--ink-muted)' }}>插入深度 (Depth)</span>
                    <span style={{ fontWeight: 600 }}>Depth {book.authorsNote.depth}</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={0}
                    max={10}
                    step={1}
                    value={book.authorsNote.depth}
                    onChange={(e) =>
                      updateBook({
                        ...book,
                        authorsNote: { ...book.authorsNote, depth: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <button
                  onClick={async () => {
                    await updateBook({
                      ...book,
                      authorsNote: { ...book.authorsNote, text: anDraft.trim() },
                    });
                    showToast('已保存作者注释');
                  }}
                  className="btn-glass tactile"
                  style={{ height: 34, fontSize: 12 }}
                >
                  保存作者注释
                </button>
              </div>

              <div className="set-group-title" style={{ paddingTop: 4, paddingBottom: 0 }}>
                小说选项与酒馆兼容 (SillyTavern)
              </div>
              <div
                className="glass-card"
                style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    paddingBottom: 10,
                    borderBottom: '0.5px solid var(--divider)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>续写后自动给出 3 个剧情选项</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      开启后每次续写结束自动展示选项；关闭后可在正文底部点按钮按需生成
                    </div>
                  </div>
                  <div
                    onClick={() =>
                      updateSettings((s) => ({
                        ...s,
                        engine: { ...s.engine, autoChoices: !s.engine.autoChoices },
                      }))
                    }
                    className={`switch ${settings.engine.autoChoices ? 'active' : ''}`}
                  />
                </div>
                {(
                  [
                    ['recursiveLore', '世界书递归扫描', '允许词条内容互相触发关联世界书'],
                    ['charNote', '酒馆角色笔记注入', '自动注入角色卡内嵌的 Character Note'],
                    ['macros', '宏变量 {{user}} / {{char}}', '自动替换酒馆风格占位宏变量'],
                    ['syncChatMemory', '酒馆同步提炼记忆', '在酒馆推进剧情时同步记录关键线索'],
                  ] as Array<[keyof TavernCompatSettings, string, string]>
                ).map(([k, title, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{title}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{desc}</div>
                    </div>
                    <div
                      onClick={() =>
                        updateBook({
                          ...book,
                          tavernCompat: {
                            ...book.tavernCompat,
                            [k]: !book.tavernCompat[k],
                          },
                        })
                      }
                      className={`switch ${book.tavernCompat[k] ? 'active' : ''}`}
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {sub === 'export' && (
            <>
              <div className="glass-card" style={{ padding: '14px 15px' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 4 }}>
                  《{book.title}》
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  共 {book.chapters.length} 章 · {formatWordCount(stat.words)} · {stat.branches} 条分支
                </div>
              </div>

              <div className="set-group-title" style={{ paddingBottom: 0 }}>
                导出范围
              </div>
              <div className="seg-track">
                {(
                  [
                    ['main', '仅正文主线'],
                    ['branches', '含平行分支'],
                    ['full', '含记忆资产'],
                  ] as Array<[ExportScope, string]>
                ).map(([sc, label]) => (
                  <button
                    key={sc}
                    onClick={() => setExportScope(sc)}
                    className={`seg-btn ${exportScope === sc ? 'active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => exportBook(book.id, 'txt', exportScope)}
                className="btn-glass tactile"
                style={{ height: 44, fontSize: 13 }}
              >
                导出纯文本 (.txt)
              </button>
              <button
                onClick={() => exportBook(book.id, 'md', exportScope)}
                className="btn-glass tactile"
                style={{ height: 44, fontSize: 13 }}
              >
                导出 Markdown (.md)
              </button>
              <button
                onClick={() => exportBook(book.id, 'json', exportScope)}
                className="btn-glass tactile"
                style={{ height: 44, fontSize: 13 }}
              >
                导出回声与酒馆数据包 (.json)
              </button>
              <button
                onClick={() => exportBook(book.id, 'zip', exportScope)}
                className="btn-primary tactile"
                style={{ height: 44, fontSize: 13 }}
              >
                打包完整归档含插画 (.echo.zip)
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Manual Memory Sheet */}
      <BottomSheet
        open={addMemOpen}
        title="新增长期记忆"
        onClose={() => setAddMemOpen(false)}
      >
        <textarea
          className="field"
          rows={3}
          placeholder="输入剧情关键线索、伏笔或人物状态变化…"
          value={newMemText}
          onChange={(e) => setNewMemText(e.target.value)}
        />
        <button
          onClick={async () => {
            if (!newMemText.trim()) return;
            await addMemory(newMemText, 'manual');
            setNewMemText('');
            setAddMemOpen(false);
            showToast('已添加记忆条目');
          }}
          className="btn-primary tactile"
          style={{ height: 40, fontSize: 13 }}
        >
          添加到本书记忆
        </button>
      </BottomSheet>
    </section>
  );
};
