import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import {
  getActivePath,
  getActiveVariant,
  getNodeBranchMeta,
  getSiblingBranches,
  groupPathByTurn,
} from '@/core/narrative/storyTree';
import { useStreamingTypewriter } from '@/hooks/useTypewriter';
import { IllustrationCard } from '@/components/Avatar';
import { AutoGrowComposer } from '@/components/AutoGrowComposer';
import { BottomSheet } from '@/components/BottomSheet';
import {
  IconAdvance,
  IconMore,
  IconRewind,
  IconRewrite,
  IconSettings,
} from '@/components/Icons';

export const ReaderScreen: React.FC = () => {
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeNodes = useEchoStore((s) => s.activeNodes);
  const stream = useEchoStore((s) => s.stream);
  const choicesLoading = useEchoStore((s) => s.choicesLoading);
  const directorDraftLoading = useEchoStore((s) => s.directorDraftLoading);
  const illustratingNodeId = useEchoStore((s) => s.illustratingNodeId);
  const illustratingStage = useEchoStore((s) => s.illustratingStage);
  const illustrationError = useEchoStore((s) => s.illustrationError);

  const setScreen = useEchoStore((s) => s.setScreen);
  const enterTheater = useEchoStore((s) => s.enterTheater);
  const openTavern = useEchoStore((s) => s.openTavern);
  const switchChapter = useEchoStore((s) => s.switchChapter);
  const addChapter = useEchoStore((s) => s.addChapter);
  const renameChapter = useEchoStore((s) => s.renameChapter);
  const runContinue = useEchoStore((s) => s.runContinue);
  const runRewriteNode = useEchoStore((s) => s.runRewriteNode);
  const runRewriteTurn = useEchoStore((s) => s.runRewriteTurn);
  const runForkBranchNode = useEchoStore((s) => s.runForkBranchNode);
  const rewindToNode = useEchoStore((s) => s.rewindToNode);
  const generateChoices = useEchoStore((s) => s.generateChoices);
  const generateDirectorInstruction = useEchoStore((s) => s.generateDirectorInstruction);
  const clearChoices = useEchoStore((s) => s.clearChoices);
  const retryLastStream = useEchoStore((s) => s.retryLastStream);
  const clearStreamError = useEchoStore((s) => s.clearStreamError);
  const abortStream = useEchoStore((s) => s.abortStream);
  const generateNodeIllustration = useEchoStore((s) => s.generateNodeIllustration);
  const selectNodeVariant = useEchoStore((s) => s.selectNodeVariant);
  const switchNodeSibling = useEchoStore((s) => s.switchNodeSibling);
  const editNodeText = useEchoStore((s) => s.editNodeText);
  const deleteNodeFromPath = useEchoStore((s) => s.deleteNodeFromPath);
  const openConfirm = useEchoStore((s) => s.openConfirm);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedTurnKey, setExpandedTurnKey] = useState<string | null>(null);
  const [directorInput, setDirectorInput] = useState('');
  const [showThinking, setShowThinking] = useState(false);

  // Restrained auxiliary sheets
  const [chapterSheetOpen, setChapterSheetOpen] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [renamingChId, setRenamingChId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const [branchSheetNodeId, setBranchSheetNodeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledKeyRef = useRef<string>('');

  const book = books.find((b) => b.id === activeBookId);
  const activeChapter = book
    ? book.chapters.find((c) => c.id === book.activeChapterId) ?? book.chapters[0]
    : null;

  const activePath = useMemo(
    () => getActivePath(activeNodes, activeChapter?.rootNodeId ?? null),
    [activeNodes, activeChapter?.rootNodeId]
  );

  const turnGroups = useMemo(() => groupPathByTurn(activePath), [activePath]);

  // Smooth character-by-character typewriter for live streaming text
  const typedStreamText = useStreamingTypewriter(stream.visibleText, stream.active);

  // Always land at the bottom when opening a book or switching chapters
  useEffect(() => {
    if (!book || !activeChapter || activePath.length === 0) return;
    const key = `${book.id}:${activeChapter.id}`;
    if (lastScrolledKeyRef.current === key) return;
    lastScrolledKeyRef.current = key;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [book?.id, activeChapter?.id, activePath.length]);

  // Keep canvas scrolled gently toward the bottom as typed text grows
  useEffect(() => {
    if (stream.active && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [stream.active, typedStreamText]);

  if (!book || !activeChapter) {
    return (
      <section
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>尚未打开书目</div>
        <button
          onClick={() => setScreen('home')}
          className="btn-primary tactile"
          style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
        >
          返回书架
        </button>
      </section>
    );
  }

  const rdThemeId =
    book.readingTheme === 'follow' ? settings.defaultReadingTheme : book.readingTheme;
  const styleName =
    settings.styles.find((s) => s.id === book.styleId)?.name ??
    settings.styles[0]?.name ??
    '电影白描';

  const selectedNode = selectedNodeId
    ? activePath.find((n) => n.id === selectedNodeId) ?? null
    : null;

  const branchSheetNode = branchSheetNodeId
    ? activeNodes.find((n) => n.id === branchSheetNodeId) ?? null
    : null;

  const choices = book.currentChoices ?? [];

  const scrollToBottomSoon = () => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
  };

  const handleContinueSubmit = async () => {
    if (stream.active) {
      abortStream();
      return;
    }
    const dir = directorInput.trim();
    setDirectorInput('');
    setSelectedNodeId(null);
    setExpandedTurnKey(null);
    scrollToBottomSoon();
    if (dir) {
      await runContinue(dir, { appendUserBubble: true });
    } else {
      await runContinue();
    }
  };

  const handleSelectChoice = async (opt: string) => {
    setSelectedNodeId(null);
    setExpandedTurnKey(null);
    scrollToBottomSoon();
    await runContinue(opt, { appendUserBubble: true });
  };

  const handleGenerateDraft = async () => {
    const draft = await generateDirectorInstruction();
    if (draft) {
      setDirectorInput(draft);
    }
  };

  return (
    <section
      className={`rd-${rdThemeId}`}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
        background: 'var(--rd-bg)',
        color: 'var(--rd-ink)',
        transition: 'background 0.3s ease, color 0.3s ease',
      }}
    >
      {/* Clean Top Bar: Back + Title/Chapter + Theater + Tavern + Settings */}
      <header
        style={{
          padding: 'calc(var(--safe-top) + 2px) 12px 10px',
          borderBottom: '0.5px solid var(--rd-div)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          background: 'var(--rd-bar)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          zIndex: 20,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
          <button
            onClick={() => {
              setSelectedNodeId(null);
              setScreen('home');
            }}
            className="back-pill tactile"
            style={{ height: 29, padding: '0 9px', fontSize: 11.5, flexShrink: 0 }}
          >
            ← 返回
          </button>
          <button
            onClick={() => setChapterSheetOpen(true)}
            style={{ minWidth: 0, flex: 1, textAlign: 'left' }}
            title="点击切换或新建章节"
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {book.title}
            </div>
            <div
              style={{
                fontSize: 10.5,
                color: 'var(--rd-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {activeChapter.title} ▾
            </div>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <button
            onClick={() => {
              setSelectedNodeId(null);
              enterTheater(0);
            }}
            className="btn-primary tactile"
            style={{ height: 29, padding: '0 10px', fontSize: 11.5 }}
          >
            剧场
          </button>
          <button
            onClick={() => {
              setSelectedNodeId(null);
              openTavern();
            }}
            className="btn-glass tactile"
            style={{ height: 29, padding: '0 10px', fontSize: 11.5 }}
          >
            酒馆
          </button>
          <button
            onClick={() => {
              setSelectedNodeId(null);
              setScreen('book-settings');
            }}
            className="top-icon-btn tactile"
            style={{ width: 29, height: 29 }}
            title="本书设置"
            aria-label="本书设置"
          >
            <IconSettings size={14} />
          </button>
        </div>
      </header>

      {/* Main Novel Reading Canvas */}
      <div
        ref={scrollRef}
        className="no-scroll"
        onClick={() => {
          if (selectedNodeId) setSelectedNodeId(null);
          if (expandedTurnKey) setExpandedTurnKey(null);
        }}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px 22px 26px',
        }}
      >
        <div
          style={{
            marginBottom: 18,
            paddingBottom: 14,
            borderBottom: '0.5px solid var(--rd-div)',
          }}
        >
          <div style={{ fontSize: 11, color: 'var(--rd-muted)', marginBottom: 5 }}>
            {book.genre} · {styleName}
          </div>
          <h2
            className="serif"
            style={{ margin: 0, fontSize: 20, fontWeight: 600, color: 'var(--rd-ink)' }}
          >
            {activeChapter.title}
          </h2>
        </div>

        {/* Active StoryTree Turns with Subtle Distinction & Immersive "..." Icon Menu */}
        <div
          className="serif"
          style={{
            fontSize: 'var(--prose-size)',
            lineHeight: 1.95,
          }}
        >
          {turnGroups.length === 0 && !stream.active && (
            <div
              style={{
                padding: '18px 4px',
                fontFamily: 'var(--font-sans)',
                fontSize: 13,
                color: 'var(--rd-muted)',
                lineHeight: 1.7,
              }}
            >
              本章尚未落笔。可以在底部输入剧情动作、点「续写指令」，或直接轻点「续写」开启正文。
            </div>
          )}

          {turnGroups.map((group, turnIdx) => {
            const isLastTurn = turnIdx === turnGroups.length - 1;
            const isUserTurn = turnIdx > 0 && group.source === 'user';
            const menuOpen = expandedTurnKey === group.key;

            return (
              <div key={group.key} className="turn-block">
                <div className="turn-paragraphs">
                  {group.nodes.map((node) => {
                    const active = getActiveVariant(node);
                    const branchMeta = getNodeBranchMeta(activeNodes, node);
                    const isSelected = selectedNodeId === node.id;
                    const isRewritingThis =
                      stream.active && stream.mode === 'rewrite' && stream.targetNodeId === node.id;
                    const isIllustratingThis = illustratingNodeId === node.id;
                    const hasIllError = illustrationError?.nodeId === node.id;
                    const hasIllustration = Boolean(
                      active.illustrationBlobId || active.illustrationUrl
                    );

                    return (
                      <div
                        key={node.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedTurnKey(null);
                          setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                        }}
                        className={`prose-para ${isSelected ? 'selected' : ''}`}
                      >
                        {branchMeta.hasAnyBranch && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setBranchSheetNodeId(node.id);
                            }}
                            className="branch-pill tactile"
                            title="切换重写版本或平行时间线分支"
                          >
                            {branchMeta.variantCount > 1
                              ? `${branchMeta.activeVariantIdx + 1}/${branchMeta.variantCount}`
                              : `分支 ${branchMeta.activeSiblingIdx + 1}/${branchMeta.siblingCount}`}
                          </button>
                        )}

                        {isUserTurn ? (
                          <div
                            className="turn-user-quote serif"
                            style={{
                              fontSize: '0.96em',
                              color: 'var(--rd-ink)',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {active.text}
                          </div>
                        ) : (
                          <span style={{ whiteSpace: 'pre-wrap' }}>{active.text}</span>
                        )}

                        {isRewritingThis && (
                          <div
                            style={{
                              marginTop: 10,
                              paddingTop: 8,
                              borderTop: '0.5px dashed var(--rd-div)',
                              fontSize: '0.98em',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {typedStreamText ? (
                              <>
                                <span>{typedStreamText}</span>
                                <span className="stream-cursor" />
                              </>
                            ) : (
                              <span className="thinking-dots">
                                <i />
                                <i />
                                <i />
                                <span>{stream.inThinking ? '正在构思重写…' : '正在重写…'}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {isIllustratingThis && (
                          <div
                            className="shimmer-box"
                            style={{
                              marginTop: 10,
                              height: 116,
                              borderRadius: 16,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'var(--font-sans)',
                              fontSize: 12,
                              color: 'var(--ink-muted)',
                            }}
                          >
                            {illustratingStage || '正在绘制氛围插画…'}
                          </div>
                        )}

                        {hasIllError && illustrationError && (
                          <div className="inline-err" onClick={(e) => e.stopPropagation()}>
                            <div>插画生成未完成：{illustrationError.message}</div>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <button
                                onClick={() => generateNodeIllustration(node.id)}
                                className="btn-glass tactile"
                                style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
                              >
                                重试生图
                              </button>
                              <button
                                onClick={() => setScreen('settings', { settingsSub: 'api' })}
                                className="btn-primary tactile"
                                style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
                              >
                                检查生图 API
                              </button>
                            </div>
                          </div>
                        )}

                        {hasIllustration && !isIllustratingThis && (
                          <IllustrationCard
                            blobId={active.illustrationBlobId}
                            remoteUrl={active.illustrationUrl}
                            title={book.title}
                            modelName={active.illustrationModel}
                            onPreview={(url) => setLightboxUrl(url)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Ultra-Immersive Per-Turn "..." -> Icon-Only Action Tray */}
                {!stream.active && (
                  <div className="turn-more-row" onClick={(e) => e.stopPropagation()}>
                    {menuOpen && (
                      <div className="turn-icon-tray">
                        {!isUserTurn && (
                          <button
                            type="button"
                            className="turn-icon-btn tactile"
                            title="重新生成这一段"
                            aria-label="重写"
                            onClick={() => {
                              setSelectedNodeId(null);
                              setExpandedTurnKey(null);
                              runRewriteTurn(group.firstNode.id, group.lastNode.id);
                            }}
                          >
                            <IconRewrite size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="turn-icon-btn tactile"
                          title={isLastTurn ? '继续推进剧情' : '从这一段之后继续推进'}
                          aria-label="推进"
                          onClick={() => {
                            setSelectedNodeId(null);
                            setExpandedTurnKey(null);
                            if (isLastTurn) {
                              runContinue();
                            } else {
                              runContinue(undefined, { afterNodeId: group.lastNode.id });
                            }
                          }}
                        >
                          <IconAdvance size={13} />
                        </button>
                        {!isLastTurn && (
                          <button
                            type="button"
                            className="turn-icon-btn tactile"
                            title="回退剧情至这一段末尾"
                            aria-label="回到这里"
                            onClick={() => {
                              setSelectedNodeId(null);
                              setExpandedTurnKey(null);
                              openConfirm({
                                title: '回到这里',
                                message: '确定回到这一段？之后的剧情节点将被移除并从此处重新展开。',
                                okLabel: '确定回到这里',
                                danger: true,
                                onConfirm: () => rewindToNode(group.lastNode.id),
                              });
                            }}
                          >
                            <IconRewind size={13} />
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className={`turn-icon-btn quiet tactile ${menuOpen ? 'active' : ''}`}
                      title="展开段落操作"
                      aria-label="段落操作"
                      onClick={() =>
                        setExpandedTurnKey((prev) => (prev === group.key ? null : group.key))
                      }
                    >
                      <IconMore size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Live Streaming Output Preview (Zero Green Box, Smooth Typewriter) */}
          {stream.active && stream.mode !== 'rewrite' && (
            <div className="turn-block">
              {stream.thinkingText && settings.engine.foldCoT && (
                <div style={{ marginBottom: 10, fontFamily: 'var(--font-sans)' }}>
                  <button
                    onClick={() => setShowThinking((v) => !v)}
                    style={{
                      fontSize: 11,
                      color: 'var(--accent)',
                      fontWeight: 500,
                      padding: '2px 9px',
                      borderRadius: 999,
                      border: '0.5px solid var(--rd-div)',
                    }}
                  >
                    {stream.inThinking ? '深度思考中…' : '已折叠思考过程'}{' '}
                    {showThinking ? '▴' : '▾'}
                  </button>
                  {showThinking && (
                    <div
                      style={{
                        marginTop: 6,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--card-bg)',
                        border: '0.5px solid var(--rd-div)',
                        fontSize: 11.5,
                        lineHeight: 1.55,
                        color: 'var(--ink-muted)',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {stream.thinkingText}
                    </div>
                  )}
                </div>
              )}

              {typedStreamText ? (
                <div style={{ whiteSpace: 'pre-wrap' }}>
                  <span>{typedStreamText}</span>
                  <span className="stream-cursor" />
                </div>
              ) : (
                <div className="thinking-dots">
                  <i />
                  <i />
                  <i />
                  <span>{stream.inThinking ? '构思情节中…' : '正在落笔…'}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Non-blocking Inline Error Retry Strip */}
        {stream.error && (
          <div className="inline-err">
            <div style={{ lineHeight: 1.55 }}>{stream.error}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {stream.lastRetryPayload && (
                <button
                  onClick={retryLastStream}
                  className="btn-primary tactile"
                  style={{ height: 28, padding: '0 12px', fontSize: 11.5 }}
                >
                  重试
                </button>
              )}
              <button
                onClick={() => {
                  clearStreamError();
                  setScreen('settings', { settingsSub: 'api' });
                }}
                className="btn-glass tactile"
                style={{ height: 28, padding: '0 12px', fontSize: 11.5 }}
              >
                配置 / 检查 API
              </button>
              <button
                onClick={clearStreamError}
                style={{ fontSize: 11.5, color: 'var(--rd-muted)', marginLeft: 'auto' }}
              >
                收起
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Permanently Pinned Bottom Dock: 3 Choices + Auto-Growing Input + 续写指令 */}
      <AutoGrowComposer
        value={directorInput}
        onChange={setDirectorInput}
        onSubmit={handleContinueSubmit}
        onAbort={abortStream}
        streaming={stream.active}
        placeholder="输入你的动作、对白或剧情走向（会写入正文），留空直接续写…"
        submitLabel="续写"
        choices={choices}
        choicesLoading={choicesLoading}
        onSelectChoice={handleSelectChoice}
        onGenerateChoices={() => generateChoices(false)}
        onClearChoices={clearChoices}
        draftLoading={directorDraftLoading}
        onGenerateDraft={handleGenerateDraft}
      />

      {/* Selected Paragraph Floating Capsule */}
      {selectedNode && !stream.active && (
        <div
          className="para-capsule"
          style={{ bottom: 'calc(112px + var(--safe-bottom))' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              const id = selectedNode.id;
              setSelectedNodeId(null);
              runRewriteNode(id);
            }}
          >
            换种写法
          </button>
          <button
            onClick={() => {
              const id = selectedNode.id;
              setSelectedNodeId(null);
              runForkBranchNode(id);
            }}
          >
            新增分支
          </button>
          <button
            onClick={() => {
              const id = selectedNode.id;
              setSelectedNodeId(null);
              generateNodeIllustration(id);
            }}
          >
            生图插画
          </button>
          <button
            onClick={() => {
              const active = getActiveVariant(selectedNode);
              setEditingNodeId(selectedNode.id);
              setEditDraft(active.text);
              setSelectedNodeId(null);
            }}
          >
            编辑
          </button>
        </div>
      )}

      {/* Chapter Directory & Create/Rename Sheet */}
      <BottomSheet
        open={chapterSheetOpen}
        title={`章节目录 · ${book.chapters.length} 章`}
        onClose={() => {
          setChapterSheetOpen(false);
          setRenamingChId(null);
        }}
      >
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          {book.chapters.map((ch) => {
            const active = ch.id === book.activeChapterId;
            const isRen = renamingChId === ch.id;
            return (
              <div
                key={ch.id}
                className="set-row"
                style={{ cursor: 'default', justifyContent: 'space-between' }}
              >
                {isRen ? (
                  <div style={{ flex: 1, display: 'flex', gap: 6 }}>
                    <input
                      className="field"
                      style={{ padding: '7px 10px', fontSize: 12.5 }}
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                    />
                    <button
                      onClick={async () => {
                        await renameChapter(ch.id, renameText);
                        setRenamingChId(null);
                      }}
                      className="btn-primary tactile"
                      style={{ height: 34, padding: '0 12px', fontSize: 12 }}
                    >
                      保存
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={async () => {
                        await switchChapter(ch.id);
                        setChapterSheetOpen(false);
                      }}
                      style={{ flex: 1, textAlign: 'left', minWidth: 0 }}
                    >
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: active ? 600 : 500,
                          color: active ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        {ch.title} {active ? '· 当前' : ''}
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setRenamingChId(ch.id);
                        setRenameText(ch.title);
                      }}
                      style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}
                    >
                      重命名
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="field"
            placeholder={`新章节名（如：第${book.chapters.length + 1}章 · …）`}
            value={newChapterTitle}
            onChange={(e) => setNewChapterTitle(e.target.value)}
          />
          <button
            onClick={async () => {
              await addChapter(newChapterTitle);
              setNewChapterTitle('');
              setChapterSheetOpen(false);
            }}
            className="btn-primary tactile"
            style={{ height: 42, padding: '0 16px', fontSize: 12.5, flexShrink: 0 }}
          >
            + 新章
          </button>
        </div>
      </BottomSheet>

      {/* Branch & Variant Switcher Sheet */}
      <BottomSheet
        open={Boolean(branchSheetNode)}
        title="平行版本与时间线分支"
        onClose={() => setBranchSheetNodeId(null)}
      >
        {branchSheetNode && (() => {
          const siblings = getSiblingBranches(activeNodes, branchSheetNode);
          return (
            <>
              {branchSheetNode.variants.length > 1 && (
                <>
                  <div className="set-group-title" style={{ paddingBottom: 0 }}>
                    同段换写版本 ({branchSheetNode.variants.length})
                  </div>
                  {branchSheetNode.variants.map((v, idx) => {
                    const on = idx === branchSheetNode.activeVariantIdx;
                    return (
                      <button
                        key={v.id}
                        onClick={async () => {
                          await selectNodeVariant(branchSheetNode.id, idx);
                          setBranchSheetNodeId(null);
                        }}
                        className={`style-card tactile ${on ? 'active' : ''}`}
                        style={{ padding: 12 }}
                      >
                        <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                          写法 {idx + 1} {on ? '· 当前显示' : ''}
                        </div>
                        <div
                          className="serif clamp-3"
                          style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--ink)' }}
                        >
                          {v.text}
                        </div>
                      </button>
                    );
                  })}
                </>
              )}

              {siblings.length > 1 && (
                <>
                  <div className="set-group-title" style={{ paddingBottom: 0, marginTop: 4 }}>
                    平行时间线分支 ({siblings.length})
                  </div>
                  {siblings.map((sib, idx) => {
                    const on = sib.id === branchSheetNode.id;
                    const sv = getActiveVariant(sib);
                    return (
                      <button
                        key={sib.id}
                        onClick={async () => {
                          await switchNodeSibling(branchSheetNode.id, sib.id);
                          setBranchSheetNodeId(null);
                        }}
                        className={`style-card tactile ${on ? 'active' : ''}`}
                        style={{ padding: 12 }}
                      >
                        <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                          时间线分支 {idx + 1} {on ? '· 当前主线' : ''}
                        </div>
                        <div
                          className="serif clamp-3"
                          style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--ink)' }}
                        >
                          {sv.text}
                        </div>
                      </button>
                    );
                  })}
                </>
              )}
            </>
          );
        })()}
      </BottomSheet>

      {/* Paragraph Manual Edit Sheet */}
      <BottomSheet
        open={Boolean(editingNodeId)}
        title="编辑段落正文"
        onClose={() => setEditingNodeId(null)}
        rightAction={
          editingNodeId ? (
            <button
              onClick={() => {
                const targetId = editingNodeId;
                setEditingNodeId(null);
                openConfirm({
                  title: '移除段落',
                  message: '确定从当前主线中移除该段落？',
                  okLabel: '移除',
                  danger: true,
                  onConfirm: () => deleteNodeFromPath(targetId),
                });
              }}
              style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 500 }}
            >
              删除
            </button>
          ) : null
        }
      >
        <textarea
          className="field serif"
          rows={6}
          value={editDraft}
          onChange={(e) => setEditDraft(e.target.value)}
        />
        <button
          onClick={async () => {
            if (editingNodeId) {
              await editNodeText(editingNodeId, editDraft);
              setEditingNodeId(null);
            }
          }}
          className="btn-primary tactile"
          style={{ height: 42, fontSize: 13 }}
        >
          保存修改
        </button>
      </BottomSheet>

      {/* Illustration Lightbox */}
      {lightboxUrl && (
        <div
          className="dialog-backdrop"
          onClick={() => setLightboxUrl(null)}
          style={{ padding: 16 }}
        >
          <img
            src={lightboxUrl}
            referrerPolicy="no-referrer"
            alt="插画预览"
            style={{
              maxWidth: '100%',
              maxHeight: '80%',
              borderRadius: 18,
              boxShadow: '0 24px 54px rgba(0,0,0,0.55)',
            }}
          />
        </div>
      )}
    </section>
  );
};
