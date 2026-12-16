import React, { useEffect, useMemo, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { getActivePath } from '@/core/narrative/storyTree';
import { nodesToTheaterBeats } from '@/core/narrative/theaterParser';
import { useStreamingTypewriter, useVNTypewriter } from '@/hooks/useTypewriter';
import { PortraitVisual } from '@/components/Avatar';
import { AutoGrowComposer } from '@/components/AutoGrowComposer';
import { BottomSheet } from '@/components/BottomSheet';

export const TheaterScreen: React.FC = () => {
  const open = useEchoStore((s) => s.theaterOpen);
  const theaterIdx = useEchoStore((s) => s.theaterIdx);
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const assets = useEchoStore((s) => s.assets);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeNodes = useEchoStore((s) => s.activeNodes);
  const stream = useEchoStore((s) => s.stream);
  const choicesLoading = useEchoStore((s) => s.choicesLoading);
  const directorDraftLoading = useEchoStore((s) => s.directorDraftLoading);

  const exitTheater = useEchoStore((s) => s.exitTheater);
  const setTheaterIdx = useEchoStore((s) => s.setTheaterIdx);
  const runContinue = useEchoStore((s) => s.runContinue);
  const abortStream = useEchoStore((s) => s.abortStream);
  const generateChoices = useEchoStore((s) => s.generateChoices);
  const generateDirectorInstruction = useEchoStore((s) => s.generateDirectorInstruction);
  const clearChoices = useEchoStore((s) => s.clearChoices);
  const showToast = useEchoStore((s) => s.showToast);

  const [logOpen, setLogOpen] = useState(false);
  const [performOpen, setPerformOpen] = useState(false);
  const [performInput, setPerformInput] = useState('');
  const [manualChoicesShown, setManualChoicesShown] = useState(false);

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

  const beats = useMemo(() => {
    const path = getActivePath(activeNodes, activeChapter?.rootNodeId ?? null);
    return nodesToTheaterBeats(path, mountedChars.length ? mountedChars : assets);
  }, [activeNodes, activeChapter?.rootNodeId, mountedChars, assets]);

  const safeIdx = Math.max(0, Math.min(Math.max(0, beats.length - 1), theaterIdx));
  const currentBeat = beats[safeIdx] ?? null;

  // Reset perform panel cleanly when Theater closes
  useEffect(() => {
    if (!open) {
      setPerformOpen(false);
      setManualChoicesShown(false);
    }
  }, [open]);

  // Classic Visual Novel character-by-character typewriter (no auto-next!)
  const { displayedText, isTyping, finishNow } = useVNTypewriter(
    open && !stream.active && currentBeat ? currentBeat.text : '',
    `${open ? 'open' : 'closed'}-${currentBeat?.id ?? 'none'}-${safeIdx}`,
    28
  );

  // Smooth typewriter while live streaming the next scene
  const typedStreamText = useStreamingTypewriter(stream.visibleText, open && stream.active);

  if (!open || !book || !activeChapter) return null;

  const speakerAsset = currentBeat?.charId
    ? assets.find((a) => a.id === currentBeat.charId) ?? null
    : null;

  const hasSpeaker = Boolean(currentBeat?.speaker);
  const choices = book.currentChoices ?? [];
  const showTheaterChoices = settings.engine.autoChoices || manualChoicesShown;

  const handleStageTap = () => {
    if (stream.active) return;
    if (performOpen) {
      setPerformOpen(false);
      return;
    }
    if (isTyping) {
      finishNow();
      return;
    }
    if (safeIdx < beats.length - 1) {
      setTheaterIdx(safeIdx + 1);
    } else {
      showToast('已至本幕末尾，点右下角「演绎」继续推进');
    }
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (safeIdx > 0) setTheaterIdx(safeIdx - 1);
  };

  const handleTogglePerform = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPerformOpen((prev) => {
      const next = !prev;
      if (next) {
        setManualChoicesShown(false);
        if (settings.engine.autoChoices && choices.length === 0 && !choicesLoading) {
          generateChoices(true).catch(() => {});
        }
      }
      return next;
    });
  };

  const handlePerformSubmit = async () => {
    if (stream.active) {
      abortStream();
      return;
    }
    const dir = performInput.trim();
    setPerformInput('');
    setPerformOpen(false);
    // Never auto-advance beats after generation; user stays in full control
    if (dir) {
      await runContinue(dir, { appendUserBubble: true });
    } else {
      await runContinue();
    }
  };

  const handleSelectChoice = async (opt: string) => {
    setPerformOpen(false);
    await runContinue(opt, { appendUserBubble: true });
  };

  const handleGenerateDraft = async () => {
    const draft = await generateDirectorInstruction();
    if (draft) {
      setPerformInput(draft);
    }
  };

  return (
    <section className="th-stage">
      {/* Ambient Drifting Mist Orbs */}
      <div
        className="th-orb"
        style={{ width: 240, height: 240, top: -40, right: -40, background: 'var(--orb-a)' }}
      />
      <div
        className="th-orb"
        style={{
          width: 260,
          height: 260,
          bottom: 160,
          left: -60,
          background: 'var(--orb-b)',
          animationDelay: '-4s',
        }}
      />

      {/* Top Glass Header (Zero Auto-Advance Button) */}
      <header
        style={{
          position: 'relative',
          zIndex: 20,
          padding: 'calc(var(--safe-top) + 2px) 14px 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          flexShrink: 0,
        }}
      >
        <button onClick={exitTheater} className="back-pill tactile">
          ← 返回小说
        </button>
        <div
          className="back-pill"
          style={{
            maxWidth: 148,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontWeight: 500,
          }}
        >
          {activeChapter.title}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setLogOpen(true);
          }}
          className="back-pill tactile"
          style={{ padding: '0 11px' }}
        >
          回顾
        </button>
      </header>

      {/* Center Stage: Locked-Geometry Portrait Zone (Fades Gently, NEVER Jumps!) */}
      <div
        onClick={handleStageTap}
        style={{
          position: 'relative',
          zIndex: 15,
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '8px 24px',
          cursor: 'pointer',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            opacity: hasSpeaker && currentBeat?.speaker && !performOpen ? 1 : 0,
            transform: hasSpeaker && currentBeat?.speaker && !performOpen ? 'scale(1)' : 'scale(0.96)',
            transition: 'opacity 0.24s ease, transform 0.24s ease',
            pointerEvents: 'none',
          }}
        >
          {currentBeat?.speaker && (
            <>
              <div className="th-portrait-halo">
                <PortraitVisual asset={speakerAsset} fallbackName={currentBeat.speaker} />
              </div>
              <span
                className="back-pill"
                style={{
                  height: 24,
                  fontSize: 11,
                  fontWeight: 500,
                  opacity: currentBeat.mood ? 0.9 : 0,
                }}
              >
                {currentBeat.mood || ' '}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Stable Fixed-Height Visual-Novel Dialogue Box (Zero Bounce, Zero Jump, Zero Scrollbar) */}
      <div
        style={{
          position: 'relative',
          zIndex: 20,
          flexShrink: 0,
          padding: performOpen ? '0 14px 10px' : '0 16px calc(22px + var(--safe-bottom))',
        }}
      >
        <div
          onClick={handleStageTap}
          className="th-dialogue-box tall fixed-stage"
          style={{
            cursor: 'pointer',
            ...(performOpen ? { height: 196, minHeight: 196, maxHeight: 196 } : {}),
          }}
        >
          {currentBeat?.speaker && (
            <div className="th-nameplate">{currentBeat.speaker}</div>
          )}

          <div
            className="serif"
            style={{
              fontSize: 16,
              lineHeight: 1.88,
              color: 'var(--ink)',
              flex: 1,
              overflow: 'hidden',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {stream.active ? (
              typedStreamText ? (
                <>
                  <span>{typedStreamText.slice(-170)}</span>
                  <span className="stream-cursor" />
                </>
              ) : (
                <div className="thinking-dots" style={{ paddingTop: 6 }}>
                  <i />
                  <i />
                  <i />
                  <span>正在演出下一幕…</span>
                </div>
              )
            ) : currentBeat ? (
              <>
                <span>{displayedText}</span>
                {isTyping ? (
                  <span className="stream-cursor" />
                ) : (
                  <span className="th-vn-caret">▾</span>
                )}
              </>
            ) : (
              '当前章节还没有正文，轻点右下角「演绎」开启第一幕。'
            )}
          </div>

          <div
            style={{
              marginTop: 12,
              paddingTop: 11,
              borderTop: '0.5px solid var(--divider)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11.5,
              color: 'var(--ink-muted)',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={handlePrev}
              style={{
                color: 'var(--ink-muted)',
                padding: '2px 4px',
                opacity: safeIdx > 0 ? 1 : 0.36,
              }}
            >
              ← 上一句
            </button>

            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {beats.length > 0 ? `${safeIdx + 1}/${beats.length}` : '0/0'}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {safeIdx < beats.length - 1 && !performOpen && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStageTap();
                  }}
                  style={{ color: 'var(--ink-muted)', fontWeight: 500 }}
                >
                  {isTyping ? '显示全文' : '下一句 →'}
                </button>
              )}
              <button
                type="button"
                onClick={handleTogglePerform}
                disabled={stream.active}
                className={performOpen ? 'btn-glass tactile' : 'btn-primary tactile'}
                style={{ height: 27, padding: '0 12px', fontSize: 11.5 }}
              >
                {stream.active ? '演出中…' : performOpen ? '收起' : '演绎'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Theater "演绎" Bottom Panel (Shows 3 Choices above Input when autoChoices ON; Input-only when OFF) */}
      {performOpen && (
        <AutoGrowComposer
          value={performInput}
          onChange={setPerformInput}
          onSubmit={handlePerformSubmit}
          onAbort={abortStream}
          streaming={stream.active}
          placeholder="输入你的台词、动作或走向，留空直接演绎下一幕…"
          submitLabel="演绎"
          choices={choices}
          showChoices={showTheaterChoices}
          choicesLoading={choicesLoading}
          onSelectChoice={handleSelectChoice}
          onGenerateChoices={() => {
            setManualChoicesShown(true);
            generateChoices(false);
          }}
          onClearChoices={() => {
            setManualChoicesShown(false);
            clearChoices();
          }}
          draftLoading={directorDraftLoading}
          onGenerateDraft={handleGenerateDraft}
          rightSlot={
            <button
              type="button"
              onClick={() => setPerformOpen(false)}
              style={{ fontSize: 11, color: 'var(--ink-muted)' }}
            >
              收起
            </button>
          }
        />
      )}

      {/* Theater Log / Review Sheet (Tap any beat to jump) */}
      <BottomSheet open={logOpen} title="演出回顾（轻点跳转）" onClose={() => setLogOpen(false)}>
        {beats.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', textAlign: 'center', padding: 16 }}>
            暂无演出记录
          </div>
        ) : (
          beats.map((beat, i) => (
            <button
              key={beat.id}
              onClick={() => {
                setTheaterIdx(i);
                setLogOpen(false);
              }}
              style={{
                textAlign: 'left',
                paddingBottom: 10,
                borderBottom: '0.5px solid var(--divider)',
              }}
            >
              {beat.speaker && (
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    marginBottom: 3,
                  }}
                >
                  {beat.speaker}
                </div>
              )}
              <div
                className="serif"
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.75,
                  color: i === safeIdx ? 'var(--ink)' : 'var(--ink-muted)',
                  fontWeight: i === safeIdx ? 600 : 400,
                }}
              >
                {beat.text}
              </div>
            </button>
          ))
        )}
      </BottomSheet>
    </section>
  );
};

