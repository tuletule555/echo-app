import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import {
  getActivePath,
  getActiveVariant,
  getNodeBranchMeta,
  groupPathByTurn,
} from '@/core/narrative/storyTree';
import { useStreamingTypewriter } from '@/hooks/useTypewriter';
import { AvatarCircle, IllustrationCard } from '@/components/Avatar';
import {
  IconAdvance,
  IconClose,
  IconCycle,
  IconRewind,
  IconRewrite,
  IconSparkles,
} from '@/components/Icons';
import type { Asset } from '@/types/models';

/**
 * Unified Full-Screen Tavern Viewport.
 * Renders the EXACT SAME chapter StoryTree as Novel & Theater modes in a chat-bubble presentation.
 * No separate chat database, no "一键成章", no Edit/Delete clutter — shares the exact same
 * Rewrite / Advance / Rewind-to-here (hidden on last turn) icon actions as Novel mode.
 */
export const TavernSheet: React.FC = () => {
  const open = useEchoStore((s) => s.tavernOpen);
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const assets = useEchoStore((s) => s.assets);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeNodes = useEchoStore((s) => s.activeNodes);
  const stream = useEchoStore((s) => s.stream);
  const choicesLoading = useEchoStore((s) => s.choicesLoading);

  const closeTavern = useEchoStore((s) => s.closeTavern);
  const enterTheater = useEchoStore((s) => s.enterTheater);
  const runContinue = useEchoStore((s) => s.runContinue);
  const runRewriteTurn = useEchoStore((s) => s.runRewriteTurn);
  const rewindToNode = useEchoStore((s) => s.rewindToNode);
  const cycleNodeVariant = useEchoStore((s) => s.cycleNodeVariant);
  const generateChoices = useEchoStore((s) => s.generateChoices);
  const clearChoices = useEchoStore((s) => s.clearChoices);
  const retryLastStream = useEchoStore((s) => s.retryLastStream);
  const clearStreamError = useEchoStore((s) => s.clearStreamError);
  const abortStream = useEchoStore((s) => s.abortStream);
  const openConfirm = useEchoStore((s) => s.openConfirm);
  const setScreen = useEchoStore((s) => s.setScreen);

  const [input, setInput] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const book = books.find((b) => b.id === activeBookId);
  const activeChapter = book
    ? book.chapters.find((c) => c.id === book.activeChapterId) ?? book.chapters[0]
    : null;

  const mountedChars = useMemo(
    () =>
      book
        ? assets.filter(
            (a) =>
              a.type === 'character' &&
              (book.presentCharIds.includes(a.id) || book.mountedAssetIds.includes(a.id))
          )
        : [],
    [assets, book]
  );

  const activePath = useMemo(
    () => getActivePath(activeNodes, activeChapter?.rootNodeId ?? null),
    [activeNodes, activeChapter?.rootNodeId]
  );

  const turnGroups = useMemo(() => groupPathByTurn(activePath), [activePath]);

  const typedStreamText = useStreamingTypewriter(stream.visibleText, open && stream.active);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, turnGroups.length, typedStreamText]);

  if (!open || !book || !activeChapter) return null;

  const choices = book.currentChoices ?? [];
  const activePersona = settings.personas.find((p) => p.active) ?? settings.personas[0];

  const findSpeakerAsset = (charId: string | null, speakerName: string | null): Asset | null => {
    if (charId) {
      const byId = assets.find((a) => a.id === charId);
      if (byId) return byId;
    }
    if (speakerName) {
      const byName = mountedChars.find((c) => c.name === speakerName);
      if (byName) return byName;
    }
    return mountedChars[0] ?? null;
  };

  const handleSend = async () => {
    if (stream.active) {
      abortStream();
      return;
    }
    const trimmed = input.trim();
    setInput('');
    if (trimmed) {
      await runContinue(trimmed, { appendUserBubble: true });
    } else {
      await runContinue();
    }
  };

  return (
    <section className="tavern-stage">
      {/* Unified Tavern Top Header */}
      <header
        className="sub-header"
        style={{
          padding: 'calc(var(--safe-top) + 2px) 12px 10px',
          gap: 8,
        }}
      >
        <button
          onClick={closeTavern}
          className="back-pill tactile"
          style={{ height: 29, padding: '0 10px', fontSize: 11.5, flexShrink: 0 }}
        >
          ← 返回小说
        </button>

        <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
          <div
            style={{
              fontSize: 13.5,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            酒馆 · {book.title}
          </div>
          <div
            style={{
              fontSize: 10.5,
              color: 'var(--ink-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {activeChapter.title}
          </div>
        </div>

        <button
          onClick={() => {
            closeTavern();
            enterTheater(0);
          }}
          className="btn-glass tactile"
          style={{ height: 29, padding: '0 10px', fontSize: 11.5, flexShrink: 0 }}
        >
          剧场
        </button>
      </header>

      {/* Quiet Cast Bar (only when mounted characters exist) */}
      {mountedChars.length > 0 && (
        <div
          className="no-scroll"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 16px',
            borderBottom: '0.5px solid var(--divider)',
            overflowX: 'auto',
            flexShrink: 0,
            background: 'var(--card-bg)',
          }}
        >
          <span style={{ fontSize: 11, color: 'var(--ink-faint)', flexShrink: 0 }}>在场角色</span>
          {mountedChars.map((c) => (
            <div
              key={c.id}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
            >
              <AvatarCircle asset={c} size={22} />
              <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink)' }}>{c.name}</span>
            </div>
          ))}
        </div>
      )}

      {/* Unified StoryTree Chat Stream */}
      <div
        ref={listRef}
        className="no-scroll"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 15px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {turnGroups.length === 0 && !stream.active && (
          <div
            className="glass-card"
            style={{
              padding: '22px 16px',
              textAlign: 'center',
              fontSize: 12.5,
              color: 'var(--ink-muted)',
              lineHeight: 1.7,
            }}
          >
            当前章节暂无正文。在下方输入对白、动作或直接点「发送」，剧情将与小说、剧场同步展开。
          </div>
        )}

        {turnGroups.map((group, turnIdx) => {
          const isLastTurn = turnIdx === turnGroups.length - 1;
          const isUserTurn = turnIdx > 0 && group.source === 'user';
          const isRewritingThisTurn =
            stream.active &&
            stream.mode === 'rewrite' &&
            group.nodes.some((n) => n.id === stream.targetNodeId);

          // Determine speaker metadata for AI / story turn bubble
          const speakerNode = group.nodes.find((n) => {
            const v = getActiveVariant(n);
            return Boolean(v.speaker || v.charId);
          });
          const speakerVariant = speakerNode ? getActiveVariant(speakerNode) : null;
          const speakerAsset = findSpeakerAsset(
            speakerVariant?.charId ?? null,
            speakerVariant?.speaker ?? null
          );
          const speakerLabel = speakerVariant?.speaker || speakerAsset?.name || '故事旁白';

          return (
            <div
              key={group.key}
              style={{
                alignSelf: isUserTurn ? 'flex-end' : 'flex-start',
                width: isUserTurn ? 'auto' : '100%',
                maxWidth: isUserTurn ? '84%' : '94%',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                animation: 'proseReveal 0.25s var(--ease)',
              }}
            >
              {isUserTurn ? (
                <>
                  <div
                    style={{
                      fontSize: 10.5,
                      color: 'var(--ink-faint)',
                      textAlign: 'right',
                      paddingRight: 4,
                    }}
                  >
                    {activePersona?.name || '我'}
                  </div>
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: '18px 18px 4px 18px',
                      background: 'var(--primary-bg)',
                      color: 'var(--primary-ink)',
                      fontSize: 13.5,
                      lineHeight: 1.65,
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {group.nodes.map((n) => getActiveVariant(n).text).join('\n')}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, paddingLeft: 2 }}>
                    <AvatarCircle asset={speakerAsset} size={24} />
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-muted)' }}>
                      {speakerLabel}
                    </span>
                  </div>

                  <div
                    className="glass-card serif"
                    style={{
                      padding: '13px 15px',
                      borderRadius: '18px 18px 18px 4px',
                      fontSize: 14.5,
                      lineHeight: 1.85,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {group.nodes.map((node) => {
                      const active = getActiveVariant(node);
                      const branchMeta = getNodeBranchMeta(activeNodes, node);
                      return (
                        <div key={node.id}>
                          {branchMeta.hasAnyBranch && (
                            <button
                              type="button"
                              onClick={() => cycleNodeVariant(node.id)}
                              className="branch-pill tactile"
                              title="轻点切换平行版本"
                            >
                              {branchMeta.variantCount > 1
                                ? `${branchMeta.activeVariantIdx + 1}/${branchMeta.variantCount}`
                                : `分支 ${branchMeta.activeSiblingIdx + 1}/${branchMeta.siblingCount}`}
                            </button>
                          )}
                          <span style={{ whiteSpace: 'pre-wrap' }}>{active.text}</span>
                          {active.illustrationBlobId && (
                            <IllustrationCard
                              blobId={active.illustrationBlobId}
                              title={book.title}
                              modelName={active.illustrationModel}
                              onPreview={(url) => setLightboxUrl(url)}
                            />
                          )}
                        </div>
                      );
                    })}

                    {isRewritingThisTurn && (
                      <div
                        style={{
                          paddingTop: 8,
                          borderTop: '0.5px dashed var(--divider)',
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
                            <span>正在重写…</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Unified Action Icon Bar (exact same as Novel mode: 重写 / 推进 / 回到这里 — hidden on last turn) */}
              {!stream.active && (
                <div
                  className="turn-actions"
                  style={{
                    marginTop: 2,
                    justifyContent: isUserTurn ? 'flex-end' : 'flex-start',
                    paddingLeft: isUserTurn ? 0 : 4,
                    paddingRight: isUserTurn ? 4 : 0,
                  }}
                >
                  {!isUserTurn && (
                    <button
                      type="button"
                      className="turn-action-btn tactile"
                      title="重写这一段"
                      onClick={() => runRewriteTurn(group.firstNode.id, group.lastNode.id)}
                    >
                      <IconRewrite size={12.5} />
                      <span>重写</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="turn-action-btn tactile"
                    title={isLastTurn ? '继续推进剧情' : '从这一段之后继续推进'}
                    onClick={() => {
                      if (isLastTurn) {
                        runContinue();
                      } else {
                        runContinue(undefined, { afterNodeId: group.lastNode.id });
                      }
                    }}
                  >
                    <IconAdvance size={12.5} />
                    <span>推进</span>
                  </button>
                  {!isLastTurn && (
                    <button
                      type="button"
                      className="turn-action-btn tactile"
                      title="回到这里"
                      onClick={() =>
                        openConfirm({
                          title: '回到这里',
                          message: '确定回到这一段？之后的剧情节点将被移除，小说与剧场将同步回退。',
                          okLabel: '确定回到这里',
                          danger: true,
                          onConfirm: () => rewindToNode(group.lastNode.id),
                        })
                      }
                    >
                      <IconRewind size={12.5} />
                      <span>回到这里</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Live Streaming AI Bubble (Smooth Typewriter, Zero Green Box) */}
        {stream.active && stream.mode !== 'rewrite' && (
          <div
            style={{
              alignSelf: 'flex-start',
              width: '100%',
              maxWidth: '94%',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, paddingLeft: 2 }}>
              <AvatarCircle asset={mountedChars[0] ?? null} size={24} />
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-muted)' }}>
                {mountedChars[0]?.name || '故事旁白'}
              </span>
            </div>
            <div
              className="glass-card serif"
              style={{
                padding: '13px 15px',
                borderRadius: '18px 18px 18px 4px',
                fontSize: 14.5,
                lineHeight: 1.85,
                whiteSpace: 'pre-wrap',
              }}
            >
              {typedStreamText ? (
                <>
                  <span>{typedStreamText}</span>
                  <span className="stream-cursor" />
                </>
              ) : (
                <div className="thinking-dots">
                  <i />
                  <i />
                  <i />
                  <span>{stream.inThinking ? '构思回应中…' : '正在回应…'}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Inline Error Strip */}
        {stream.error && (
          <div className="inline-err" style={{ marginTop: 2 }}>
            <div>{stream.error}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {stream.lastRetryPayload && (
                <button
                  onClick={retryLastStream}
                  className="btn-primary tactile"
                  style={{ height: 28, padding: '0 11px', fontSize: 11.5 }}
                >
                  重试
                </button>
              )}
              <button
                onClick={() => {
                  clearStreamError();
                  closeTavern();
                  setScreen('settings', { settingsSub: 'api' });
                }}
                className="btn-glass tactile"
                style={{ height: 28, padding: '0 11px', fontSize: 11.5 }}
              >
                配置 / 检查 API
              </button>
              <button
                onClick={clearStreamError}
                style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}
              >
                收起
              </button>
            </div>
          </div>
        )}

        {/* 3 Plot Choices inside Tavern (when available) */}
        {!stream.active && choices.length > 0 && (
          <div className="choices-panel" style={{ marginTop: 4 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 4px',
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: 'var(--ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <IconSparkles size={12} style={{ color: 'var(--accent)' }} />
                接下来的走向
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  disabled={choicesLoading}
                  onClick={() => generateChoices(false)}
                  style={{
                    fontSize: 11,
                    color: 'var(--accent)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    opacity: choicesLoading ? 0.5 : 1,
                  }}
                >
                  <IconCycle size={11} />
                  {choicesLoading ? '生成中…' : '换一批'}
                </button>
                <button
                  type="button"
                  onClick={clearChoices}
                  style={{
                    fontSize: 11,
                    color: 'var(--ink-muted)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <IconClose size={11} />
                  收起
                </button>
              </div>
            </div>
            {choices.slice(0, 3).map((opt, idx) => (
              <button
                key={`${idx}-${opt}`}
                type="button"
                onClick={() => runContinue(opt, { appendUserBubble: true })}
                className="choice-option-btn tactile"
              >
                <span className="choice-idx">0{idx + 1}</span>
                <span style={{ flex: 1 }}>{opt}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Unified Composer */}
      <div
        style={{
          padding: '10px 14px calc(16px + var(--safe-bottom))',
          borderTop: '0.5px solid var(--divider)',
          background: 'var(--subbar-bg)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          flexShrink: 0,
        }}
      >
        {!stream.active && choices.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              disabled={choicesLoading}
              onClick={() => generateChoices(false)}
              className="btn-glass tactile"
              style={{
                height: 28,
                padding: '0 11px',
                fontSize: 11,
                color: 'var(--accent)',
                opacity: choicesLoading ? 0.6 : 1,
              }}
            >
              <IconSparkles size={12} />
              <span>{choicesLoading ? '正在生成选项…' : '生成 3 个选项'}</span>
            </button>
            <span style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>
              与小说正文实时同步
            </span>
          </div>
        )}

        <div className="director-bar">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="输入对白、动作，或直接发送推进剧情…"
            disabled={stream.active}
          />
          <button
            onClick={handleSend}
            className={stream.active ? 'btn-glass tactile' : 'btn-primary tactile'}
            style={{ height: 32, padding: '0 14px', fontSize: 12, flexShrink: 0 }}
          >
            {stream.active ? '停止' : input.trim() ? '发送' : '推进 →'}
          </button>
        </div>
      </div>

      {/* Illustration Lightbox */}
      {lightboxUrl && (
        <div
          className="dialog-backdrop"
          onClick={() => setLightboxUrl(null)}
          style={{ padding: 16 }}
        >
          <img
            src={lightboxUrl}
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
