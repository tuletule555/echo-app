import React, { useEffect, useMemo, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { getActivePath } from '@/core/narrative/storyTree';
import { nodesToTheaterBeats } from '@/core/narrative/theaterParser';
import { useStreamingTypewriter, useVNTypewriter } from '@/hooks/useTypewriter';
import { PortraitVisual } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';

export const TheaterScreen: React.FC = () => {
  const open = useEchoStore((s) => s.theaterOpen);
  const theaterIdx = useEchoStore((s) => s.theaterIdx);
  const theaterAuto = useEchoStore((s) => s.theaterAuto);
  const books = useEchoStore((s) => s.books);
  const assets = useEchoStore((s) => s.assets);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeNodes = useEchoStore((s) => s.activeNodes);
  const stream = useEchoStore((s) => s.stream);

  const exitTheater = useEchoStore((s) => s.exitTheater);
  const setTheaterIdx = useEchoStore((s) => s.setTheaterIdx);
  const setTheaterAuto = useEchoStore((s) => s.setTheaterAuto);
  const runContinue = useEchoStore((s) => s.runContinue);
  const showToast = useEchoStore((s) => s.showToast);

  const [logOpen, setLogOpen] = useState(false);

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

  // Classic Visual Novel character-by-character typewriter
  const { displayedText, isTyping, finishNow } = useVNTypewriter(
    open && !stream.active && currentBeat ? currentBeat.text : '',
    `${open ? 'open' : 'closed'}-${currentBeat?.id ?? 'none'}-${safeIdx}`,
    28
  );

  // Smooth typewriter while live streaming the next scene
  const typedStreamText = useStreamingTypewriter(stream.visibleText, open && stream.active);

  // Smart VN auto-advance: wait until typewriter finishes, then pause proportionally to sentence length
  useEffect(() => {
    if (!open || !theaterAuto || stream.active || isTyping || !currentBeat) return;
    const pauseMs = Math.max(1300, Math.min(2800, currentBeat.text.length * 22));
    const timer = window.setTimeout(() => {
      const state = useEchoStore.getState();
      if (!state.theaterAuto) return;
      if (state.theaterIdx < beats.length - 1) {
        state.setTheaterIdx(state.theaterIdx + 1);
      } else {
        state.setTheaterAuto(false);
        state.showToast('已至本章末尾');
      }
    }, pauseMs);
    return () => window.clearTimeout(timer);
  }, [open, theaterAuto, stream.active, isTyping, safeIdx, beats.length, currentBeat]);

  if (!open || !book || !activeChapter) return null;

  const speakerAsset = currentBeat?.charId
    ? assets.find((a) => a.id === currentBeat.charId) ?? null
    : null;

  const hasSpeaker = Boolean(currentBeat?.speaker);

  const handleStageTap = () => {
    if (stream.active) return;
    if (isTyping) {
      finishNow();
      return;
    }
    if (safeIdx < beats.length - 1) {
      setTheaterIdx(safeIdx + 1);
    } else {
      setTheaterAuto(false);
      showToast('已至本章末尾，可轻点右下角「续写下一幕」');
    }
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (safeIdx > 0) setTheaterIdx(safeIdx - 1);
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

      {/* Top Glass Header */}
      <header
        style={{
          position: 'relative',
          zIndex: 20,
          padding: 'calc(var(--safe-top) + 2px) 14px 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
        }}
      >
        <button onClick={exitTheater} className="back-pill tactile">
          ← 返回小说
        </button>
        <div
          className="back-pill"
          style={{
            maxWidth: 132,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontWeight: 500,
          }}
        >
          {activeChapter.title}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setTheaterAuto(!theaterAuto);
            }}
            className="back-pill tactile"
            style={{
              padding: '0 10px',
              background: theaterAuto ? 'var(--primary-bg)' : undefined,
              color: theaterAuto ? 'var(--primary-ink)' : undefined,
            }}
          >
            自动
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLogOpen(true);
            }}
            className="back-pill tactile"
            style={{ padding: '0 10px' }}
          >
            回顾
          </button>
        </div>
      </header>

      {/* Center Stage: Breathing Halo Portrait when a Character is Speaking */}
      <div
        onClick={handleStageTap}
        style={{
          position: 'relative',
          zIndex: 15,
          flex: 1,
          minHeight: hasSpeaker ? 210 : 120,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '10px 24px',
          cursor: 'pointer',
        }}
      >
        {hasSpeaker && currentBeat?.speaker && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div className="th-portrait-halo">
              <PortraitVisual asset={speakerAsset} fallbackName={currentBeat.speaker} />
            </div>
            {currentBeat.mood && (
              <span
                className="back-pill"
                style={{ height: 24, fontSize: 11, fontWeight: 500, opacity: 0.9 }}
              >
                {currentBeat.mood}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Taller Visual-Novel Liquid-Glass Dialogue Box (ZERO Scrollbar) */}
      <div
        style={{
          position: 'relative',
          zIndex: 20,
          padding: '0 16px calc(26px + var(--safe-bottom))',
        }}
      >
        <div
          onClick={handleStageTap}
          className="th-dialogue-box tall tactile"
          style={{
            cursor: 'pointer',
            minHeight: hasSpeaker ? 286 : 340,
          }}
        >
          {currentBeat?.speaker && (
            <div className="th-nameplate">{currentBeat.speaker}</div>
          )}

          <div
            className="serif"
            style={{
              fontSize: 16.5,
              lineHeight: 1.9,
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
              '当前章节还没有正文，轻点右下角「续写下一幕」开始。'
            )}
          </div>

          <div
            style={{
              marginTop: 16,
              paddingTop: 12,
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
              onClick={handlePrev}
              className="tactile"
              style={{
                color: 'var(--ink-muted)',
                padding: '2px 4px',
                opacity: safeIdx > 0 ? 1 : 0.4,
              }}
            >
              ← 上一句
            </button>

            <span>
              {beats.length > 0 ? `${safeIdx + 1}/${beats.length}` : '0/0'}
            </span>

            {beats.length === 0 || (safeIdx === beats.length - 1 && !isTyping) ? (
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  const prevLen = beats.length;
                  await runContinue();
                  setTheaterIdx(prevLen);
                }}
                disabled={stream.active}
                style={{ color: 'var(--accent)', fontWeight: 600 }}
              >
                {stream.active ? '演出中…' : '续写下一幕 →'}
              </button>
            ) : (
              <span style={{ color: 'var(--accent)', fontWeight: 500 }}>
                {isTyping ? '轻点显示全文' : '轻点继续 ▾'}
              </span>
            )}
          </div>
        </div>
      </div>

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
