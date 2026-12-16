import React from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { AvatarCircle } from '@/components/Avatar';
import { IconCycle, IconEchoMark, IconSettings, IconTrash } from '@/components/Icons';
import { formatWordCount } from '@/core/narrative/storyTree';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早安';
  if (h < 18) return '午安';
  return '晚安';
}

function getDateLabel(): string {
  const d = new Date();
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export const HomeScreen: React.FC = () => {
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const bookStats = useEchoStore((s) => s.bookStats);
  const assets = useEchoStore((s) => s.assets);
  const focusBookId = useEchoStore((s) => s.focusBookId);
  const setScreen = useEchoStore((s) => s.setScreen);
  const openBook = useEchoStore((s) => s.openBook);
  const deleteBook = useEchoStore((s) => s.deleteBook);
  const openConfirm = useEchoStore((s) => s.openConfirm);
  const cycleFocusBook = useEchoStore((s) => s.cycleFocusBook);
  const setImportSheetOpen = useEchoStore((s) => s.setImportSheetOpen);

  const persona = settings.personas.find((p) => p.active) ?? settings.personas[0];
  const personaShort = (persona?.name || '拾光').split('·').pop()?.trim() || '拾光';

  const focus = books.find((b) => b.id === focusBookId) ?? books[0] ?? null;
  const focusIdx = focus ? books.findIndex((b) => b.id === focus.id) : -1;
  const nextBook =
    books.length > 1 && focusIdx >= 0 ? books[(focusIdx + 1) % books.length] : null;

  const getStyleName = (id: string) =>
    settings.styles.find((s) => s.id === id)?.name ?? settings.styles[0]?.name ?? '电影白描';

  const findAsset = (id: string) => assets.find((a) => a.id === id) ?? null;

  const confirmDeleteBook = (bookId: string, bookTitle: string, e: React.MouseEvent) => {
    e.stopPropagation();
    openConfirm({
      title: '删除本书',
      message: `确定永久删除《${bookTitle}》及其所有章节、分支与插画？`,
      okLabel: '删除',
      danger: true,
      onConfirm: () => deleteBook(bookId),
    });
  };

  return (
    <section
      className="no-scroll"
      style={{ flex: 1, overflowY: 'auto', paddingBottom: 'calc(106px + var(--safe-bottom))' }}
    >
      <div className="hero-band">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--hero-sub)', letterSpacing: '0.05em' }}>
              回声 · ECHO · {getDateLabel()}
            </div>
            <h1
              style={{
                margin: '2px 0 0',
                fontSize: 21,
                fontWeight: 600,
                color: 'var(--hero-title)',
              }}
            >
              {getGreeting()}，{personaShort}
            </h1>
          </div>
          <button
            onClick={() => setScreen('settings')}
            className="top-icon-btn tactile"
            title="全局设置"
            aria-label="全局设置"
          >
            <IconSettings size={16} />
          </button>
        </div>

        {/* Unified Nested Focus Card (handles both Empty Bookshelf & Active Books) */}
        <div className="focus-shell">
          {!focus ? (
            <>
              <div className="focus-progress-band">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                    color: 'var(--hero-title)',
                    fontWeight: 500,
                  }}
                >
                  <span>安静的书桌 · 准备启程</span>
                  <span>0 本</span>
                </div>
                <div className="focus-bar-track">
                  <div className="focus-bar-fill" style={{ width: '0%' }} />
                </div>
              </div>

              <div className="focus-inner-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      background: 'var(--accent-soft)',
                      color: 'var(--ink)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <IconEchoMark size={24} />
                  </div>
                  <div>
                    <h2
                      className="serif"
                      style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--ink)' }}
                    >
                      开启你的第一篇故事
                    </h2>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                      小说主舞台 · 雾光剧场 · 时间锚点酒馆
                    </div>
                  </div>
                </div>
                <p
                  className="serif"
                  style={{
                    margin: '0 0 14px',
                    fontSize: 13,
                    lineHeight: 1.68,
                    color: 'var(--ink-muted)',
                  }}
                >
                  书架此刻留白。30 秒选定题材与开篇即可落笔，或导入本地小说与酒馆角色卡、世界书。
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    onClick={() => setScreen('wizard')}
                    className="btn-primary tactile"
                    style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
                  >
                    新建故事 →
                  </button>
                  <button
                    onClick={() => setImportSheetOpen(true)}
                    className="btn-glass tactile"
                    style={{ height: 36, padding: '0 14px', fontSize: 12 }}
                  >
                    导入文件
                  </button>
                </div>
              </div>

              <div className="focus-footer">
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {settings.textApis.length > 0
                    ? `已连接 ${settings.textApis.length} 个文本模型 · 纯本地离线存储`
                    : '尚未配置 API · 前往右上角设置添加密钥'}
                </span>
                {settings.textApis.length === 0 && (
                  <button
                    onClick={() => setScreen('settings', { settingsSub: 'api' })}
                    style={{
                      fontSize: 11.5,
                      color: 'var(--accent)',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    去配置 →
                  </button>
                )}
              </div>
            </>
          ) : (
            (() => {
              const activeCh =
                focus.chapters.find((c) => c.id === focus.activeChapterId) ?? focus.chapters[0];
              const stat = bookStats[focus.id] ?? { words: 0, branches: 1, excerpt: '' };
              const chShort = (activeCh?.title || '第一章').split('·')[0].trim();

              return (
                <>
                  <div className="focus-progress-band">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                        color: 'var(--hero-title)',
                        fontWeight: 500,
                      }}
                    >
                      <span>当前进度 · {chShort}</span>
                      <span>{focus.progress}%</span>
                    </div>
                    <div className="focus-bar-track">
                      <div className="focus-bar-fill" style={{ width: `${focus.progress}%` }} />
                    </div>
                  </div>

                  <div className="focus-inner-card">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 10,
                        marginBottom: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <h2
                          className="serif"
                          style={{
                            margin: '0 0 4px',
                            fontSize: 19,
                            fontWeight: 600,
                            color: 'var(--ink)',
                            lineHeight: 1.3,
                          }}
                        >
                          《{focus.title}》
                        </h2>
                        <span className="badge-default">{getStyleName(focus.styleId)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {focus.presentCharIds.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center' }}>
                            {focus.presentCharIds.slice(0, 2).map((cid, i) => (
                              <AvatarCircle
                                key={cid}
                                asset={findAsset(cid)}
                                size={28}
                                overlap={i > 0}
                              />
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => confirmDeleteBook(focus.id, focus.title, e)}
                          className="card-del-btn"
                          title="删除本书"
                          aria-label={`删除《${focus.title}》`}
                        >
                          <IconTrash size={13.5} />
                        </button>
                      </div>
                    </div>

                    <p
                      className="serif clamp-2"
                      style={{
                        margin: '0 0 10px',
                        fontSize: 13,
                        lineHeight: 1.68,
                        color: 'var(--ink-muted)',
                      }}
                    >
                      {stat.excerpt ? `「${stat.excerpt}」` : '点击继续阅读，写下本章开篇。'}
                    </p>

                    <div style={{ fontSize: 11, color: 'var(--ink-faint)', marginBottom: 13 }}>
                      {focus.genre} · {stat.branches} 条分支 · {formatWordCount(stat.words)}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        onClick={() => openBook(focus.id, false)}
                        className="btn-primary tactile"
                        style={{ height: 35, padding: '0 16px', fontSize: 12.5 }}
                      >
                        继续阅读 →
                      </button>
                      <button
                        onClick={() => openBook(focus.id, true)}
                        className="btn-glass tactile"
                        style={{ height: 35, padding: '0 13px', fontSize: 12 }}
                      >
                        进剧场
                      </button>
                      <button
                        onClick={() => setImportSheetOpen(true)}
                        className="btn-glass tactile"
                        style={{ height: 35, padding: '0 13px', fontSize: 12 }}
                      >
                        导入
                      </button>
                    </div>
                  </div>

                  <div className="focus-footer">
                    <span
                      style={{
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {nextBook
                        ? `下一篇 · 《${nextBook.title}》`
                        : `共 ${focus.chapters.length} 章 · 数据保存在本地`}
                    </span>
                    {nextBook && (
                      <button
                        onClick={cycleFocusBook}
                        className="tactile"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: 'var(--accent)',
                          fontWeight: 500,
                          flexShrink: 0,
                        }}
                        title="切换焦点书目"
                      >
                        <IconCycle size={14} />
                      </button>
                    )}
                  </div>
                </>
              );
            })()
          )}
        </div>
      </div>

      {/* Shelf Grid */}
      <div style={{ padding: '10px 18px 0' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 11,
            padding: '0 2px',
          }}
        >
          <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>我的书架</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{books.length} 本</span>
        </div>

        {books.length === 0 ? (
          <div
            className="glass-card"
            style={{
              padding: '26px 18px',
              textAlign: 'center',
              borderStyle: 'dashed',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-muted)' }}>
              书架空空如也
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--ink-faint)',
                marginTop: 5,
                lineHeight: 1.55,
              }}
            >
              轻点底部中央「+」开启新故事，或导入 .txt / .md / .epub 小说
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 11 }}>
            {books.map((b) => {
              const stat = bookStats[b.id] ?? { words: 0, branches: 1, excerpt: '' };
              return (
                <div
                  key={b.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openBook(b.id, false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openBook(b.id, false);
                    }
                  }}
                  className="glass-card tactile"
                  style={{
                    padding: '13px 12px',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: 124,
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 4,
                        marginBottom: 7,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 10.5,
                          color: 'var(--accent)',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {b.genre}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                        {b.presentCharIds.slice(0, 2).map((cid, i) => (
                          <AvatarCircle
                            key={cid}
                            asset={findAsset(cid)}
                            size={19}
                            overlap={i > 0}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={(e) => confirmDeleteBook(b.id, b.title, e)}
                          className="card-del-btn"
                          style={{ width: 22, height: 22 }}
                          title="删除本书"
                          aria-label={`删除《${b.title}》`}
                        >
                          <IconTrash size={12.5} />
                        </button>
                      </div>
                    </div>
                    <div
                      className="serif clamp-2"
                      style={{
                        fontSize: 14.5,
                        fontWeight: 600,
                        color: 'var(--ink)',
                        lineHeight: 1.35,
                      }}
                    >
                      {b.title}
                    </div>
                  </div>
                  <div
                    style={{
                      marginTop: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 10.5,
                      color: 'var(--ink-faint)',
                    }}
                  >
                    <span>{formatWordCount(stat.words)}</span>
                    <span>{b.progress}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

