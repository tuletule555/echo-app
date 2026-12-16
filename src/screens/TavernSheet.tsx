import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { repo } from '@/db/repositories';
import { getActivePath, makeId } from '@/core/narrative/storyTree';
import { composeNarrativePrompt } from '@/core/narrative/contextComposer';
import { streamTextCompletion } from '@/core/api/textGateway';
import { applyRegexRules, extractThinkingFromStream } from '@/core/compat/regexEngine';
import { BottomSheet } from '@/components/BottomSheet';
import { AvatarCircle } from '@/components/Avatar';
import type { Asset, TavernMessage, TavernSession } from '@/types/models';

export const TavernSheet: React.FC = () => {
  const open = useEchoStore((s) => s.tavernOpen);
  const tavernCharId = useEchoStore((s) => s.tavernCharId);
  const tavernQuote = useEchoStore((s) => s.tavernQuote);
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const assets = useEchoStore((s) => s.assets);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const activeNodes = useEchoStore((s) => s.activeNodes);
  const activeMemories = useEchoStore((s) => s.activeMemories);

  const closeTavern = useEchoStore((s) => s.closeTavern);
  const compileTavernToStory = useEchoStore((s) => s.compileTavernToStory);
  const setScreen = useEchoStore((s) => s.setScreen);
  const showToast = useEchoStore((s) => s.showToast);

  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [session, setSession] = useState<TavernSession | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editMsgText, setEditMsgText] = useState('');

  const abortRef = useRef<AbortController | null>(null);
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

  const fallbackNarrator: Asset = useMemo(
    () => ({
      id: 'virtual-narrator',
      type: 'character',
      name: '幕后对话者',
      tag: '临时角色',
      bio: '熟悉当前故事世界观与所有剧情线索的在场人物。',
      createdAt: 0,
      updatedAt: 0,
    }),
    []
  );

  const effectiveChar = useMemo(() => {
    const id = selectedCharId || tavernCharId || mountedChars[0]?.id;
    return (
      assets.find((a) => a.id === id) ??
      mountedChars[0] ??
      fallbackNarrator
    );
  }, [selectedCharId, tavernCharId, mountedChars, assets, fallbackNarrator]);

  useEffect(() => {
    if (open) {
      setSelectedCharId(tavernCharId || mountedChars[0]?.id || fallbackNarrator.id);
      setErrorMsg(null);
    }
  }, [open, tavernCharId, mountedChars, fallbackNarrator.id]);

  // Load persisted TavernSession anchored to current chapter & active tail node
  useEffect(() => {
    if (!open || !book || !activeChapter) return;
    let cancelled = false;
    const path = getActivePath(activeNodes, activeChapter.rootNodeId);
    const tailId = path.length ? path[path.length - 1].id : null;
    const greeting =
      effectiveChar.characterData?.first_mes?.trim() ||
      `灯影微晃，${effectiveChar.name}抬眼看向你：「此刻正值${activeChapter.title}，有什么想问的？」`;

    repo
      .getOrCreateTavernSession(book.id, effectiveChar.id, activeChapter.id, tailId, greeting)
      .then((sess) => {
        if (!cancelled) setSession(sess);
      });

    return () => {
      cancelled = true;
    };
  }, [open, book?.id, activeChapter?.id, effectiveChar.id]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [session?.messages.length, streamingReply]);

  const runTavernGeneration = async (historyBeforeReply: TavernMessage[], userMsgText: string) => {
    if (!book || !activeChapter || !session) return;

    const api =
      (book.apiId ? settings.textApis.find((a) => a.id === book.apiId) : null) ??
      (settings.defaultTextApiId
        ? settings.textApis.find((a) => a.id === settings.defaultTextApiId)
        : null) ??
      settings.textApis[0] ??
      null;

    if (!api) {
      setErrorMsg('尚未配置文本模型 API，请先前往「全局设置 → API 连接池」添加模型。');
      return;
    }

    const activePath = getActivePath(activeNodes, activeChapter.rootNodeId);
    const mountedAssets = assets.filter((a) => book.mountedAssetIds.includes(a.id));
    const style =
      settings.styles.find((s) => s.id === book.styleId) ?? settings.styles[0];

    const composed = composeNarrativePrompt({
      book,
      chapterTitle: activeChapter.title,
      activePath,
      mountedAssets: mountedAssets.some((a) => a.id === effectiveChar.id)
        ? mountedAssets
        : [...mountedAssets, effectiveChar],
      memories: activeMemories,
      style,
      settings,
      task: {
        type: 'tavern_chat',
        character: effectiveChar,
        tavernHistory: historyBeforeReply,
        userMessage: userMsgText,
        quotedParagraph: tavernQuote ?? undefined,
      },
    });

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSending(true);
    setStreamingReply('');
    setErrorMsg(null);

    let rawAcc = '';
    try {
      await streamTextCompletion({
        api,
        messages: composed.messages,
        params: settings.params,
        isAdult: settings.isAdult,
        signal: controller.signal,
        callbacks: {
          onDelta: (delta) => {
            rawAcc += delta;
            const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
            const cleaned = applyRegexRules(
              split.visible,
              composed.outputRules,
              'ai_output',
              composed.macroCtx
            );
            setStreamingReply(cleaned);
          },
        },
      });

      const split = extractThinkingFromStream(rawAcc, settings.engine.foldCoT);
      const finalText = applyRegexRules(
        split.visible,
        composed.outputRules,
        'ai_output',
        composed.macroCtx
      ).trim();

      const aiMsg: TavernMessage = {
        id: makeId('tmsg'),
        role: 'ai',
        text: finalText || '（沉默片刻，没有回应。）',
        rawThinking: split.thinking || undefined,
        createdAt: Date.now(),
      };
      const updatedSession: TavernSession = {
        ...session,
        messages: [...historyBeforeReply, { id: makeId('tmsg'), role: 'user', text: userMsgText, createdAt: Date.now() - 1 }, aiMsg],
        updatedAt: Date.now(),
      };
      // If user message was already in historyBeforeReply (regenerate), avoid duplicating it
      const lastInHist = historyBeforeReply[historyBeforeReply.length - 1];
      if (lastInHist && lastInHist.role === 'user' && lastInHist.text === userMsgText) {
        updatedSession.messages = [...historyBeforeReply, aiMsg];
      }

      await repo.saveTavernSession(updatedSession);
      setSession(updatedSession);
      setStreamingReply('');
    } catch (err) {
      if (!controller.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !session || sending) return;
    setInput('');
    const userMsg: TavernMessage = {
      id: makeId('tmsg'),
      role: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };
    const nextHistory = [...session.messages, userMsg];
    const optimistic: TavernSession = { ...session, messages: nextHistory, updatedAt: Date.now() };
    await repo.saveTavernSession(optimistic);
    setSession(optimistic);
    await runTavernGeneration(nextHistory, trimmed);
  };

  const handleRegenerate = async (msgId: string) => {
    if (!session || sending) return;
    const idx = session.messages.findIndex((m) => m.id === msgId);
    if (idx <= 0) return;
    const trimmed = session.messages.slice(0, idx);
    const lastUser = [...trimmed].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const updated: TavernSession = { ...session, messages: trimmed, updatedAt: Date.now() };
    await repo.saveTavernSession(updated);
    setSession(updated);
    await runTavernGeneration(trimmed, lastUser.text);
  };

  const handleDeleteMsg = async (msgId: string) => {
    if (!session) return;
    const updated: TavernSession = {
      ...session,
      messages: session.messages.filter((m) => m.id !== msgId),
      updatedAt: Date.now(),
    };
    await repo.saveTavernSession(updated);
    setSession(updated);
  };

  const handleSaveEditMsg = async (msgId: string) => {
    if (!session || !editMsgText.trim()) return;
    const updated: TavernSession = {
      ...session,
      messages: session.messages.map((m) =>
        m.id === msgId ? { ...m, text: editMsgText.trim() } : m
      ),
      updatedAt: Date.now(),
    };
    await repo.saveTavernSession(updated);
    setSession(updated);
    setEditingMsgId(null);
  };

  if (!book || !activeChapter) return null;

  return (
    <BottomSheet
      open={open}
      title={`酒馆 · ${effectiveChar.name}`}
      onClose={() => {
        abortRef.current?.abort();
        closeTavern();
      }}
      rightAction={
        <button
          disabled={!session || session.messages.length < 2 || sending}
          onClick={() => {
            if (!session) return;
            compileTavernToStory(effectiveChar.id, session.messages);
          }}
          className="btn-primary tactile"
          style={{
            height: 28,
            padding: '0 11px',
            fontSize: 11,
            opacity: !session || session.messages.length < 2 || sending ? 0.45 : 1,
          }}
        >
          一键成章
        </button>
      }
    >
      {/* Time Anchor + Optional Character Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <AvatarCircle asset={effectiveChar} size={30} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              当前时间锚点：{activeChapter.title}
            </div>
          </div>
        </div>
        {mountedChars.length > 1 && (
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {mountedChars.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCharId(c.id)}
                className={c.id === effectiveChar.id ? 'btn-primary' : 'btn-glass'}
                style={{ height: 24, padding: '0 8px', fontSize: 10.5 }}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quoted Paragraph Banner (when opened from Reader "问角色") */}
      {tavernQuote && (
        <div
          className="glass-card"
          style={{
            padding: '8px 11px',
            borderRadius: 12,
            fontSize: 11.5,
            color: 'var(--ink-muted)',
            borderLeft: '2.5px solid var(--accent)',
          }}
        >
          引用正文：「{tavernQuote.slice(0, 72)}
          {tavernQuote.length > 72 ? '…' : ''}」
        </div>
      )}

      {/* Messages Stream */}
      <div
        ref={listRef}
        className="no-scroll"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxHeight: 300,
          overflowY: 'auto',
          padding: '2px 0',
        }}
      >
        {(session?.messages ?? []).map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: m.role === 'user' ? '82%' : '90%',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {editingMsgId === m.id ? (
              <div className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <textarea
                  className="field"
                  rows={3}
                  value={editMsgText}
                  onChange={(e) => setEditMsgText(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setEditingMsgId(null)}
                    className="btn-glass"
                    style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                  >
                    取消
                  </button>
                  <button
                    onClick={() => handleSaveEditMsg(m.id)}
                    className="btn-primary"
                    style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                  >
                    保存
                  </button>
                </div>
              </div>
            ) : m.role === 'user' ? (
              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: '16px 16px 4px 16px',
                  background: 'var(--primary-bg)',
                  color: 'var(--primary-ink)',
                  fontSize: 13,
                  lineHeight: 1.6,
                }}
              >
                {m.text}
              </div>
            ) : (
              <div
                className="glass-card serif"
                style={{
                  padding: '11px 14px',
                  borderRadius: '16px 16px 16px 4px',
                  fontSize: 13.5,
                  lineHeight: 1.72,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {m.text}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                gap: 10,
                fontSize: 10.5,
                color: 'var(--ink-faint)',
                justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                padding: '0 4px',
              }}
            >
              {m.role === 'ai' && (
                <button onClick={() => handleRegenerate(m.id)} style={{ color: 'var(--ink-muted)' }}>
                  重说
                </button>
              )}
              <button
                onClick={() => {
                  setEditingMsgId(m.id);
                  setEditMsgText(m.text);
                }}
                style={{ color: 'var(--ink-muted)' }}
              >
                编辑
              </button>
              <button onClick={() => handleDeleteMsg(m.id)} style={{ color: 'var(--ink-muted)' }}>
                删除
              </button>
            </div>
          </div>
        ))}

        {sending && (
          <div
            className="glass-card serif"
            style={{
              alignSelf: 'flex-start',
              maxWidth: '90%',
              padding: '11px 14px',
              borderRadius: '16px 16px 16px 4px',
              fontSize: 13.5,
              lineHeight: 1.72,
              whiteSpace: 'pre-wrap',
            }}
          >
            {streamingReply || '正在回应…'}
            <span className="stream-cursor" />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="inline-err" style={{ marginTop: 0 }}>
          <div>{errorMsg}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => {
                closeTavern();
                setScreen('settings', { settingsSub: 'api' });
              }}
              className="btn-primary tactile"
              style={{ height: 28, padding: '0 11px', fontSize: 11 }}
            >
              去配置 API
            </button>
            <button
              onClick={() => setErrorMsg(null)}
              style={{ fontSize: 11, color: 'var(--ink-muted)' }}
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* Chat Composer */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="field"
          placeholder={`向${effectiveChar.name}输入对白或动作…`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {sending ? (
          <button
            onClick={() => {
              abortRef.current?.abort();
              showToast('已停止回复');
            }}
            className="btn-glass tactile"
            style={{ height: 42, padding: '0 14px', fontSize: 12.5, flexShrink: 0 }}
          >
            停止
          </button>
        ) : (
          <button
            onClick={handleSend}
            className="btn-primary tactile"
            style={{ height: 42, padding: '0 16px', fontSize: 12.5, flexShrink: 0 }}
          >
            发送
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
