import React, { useState } from 'react';
import { createQuickCharacterAsset, useEchoStore } from '@/store/useEchoStore';
import { WIZARD_GENRES } from '@/db/defaults';
import { AvatarCircle } from '@/components/Avatar';
import { StyleGrid } from '@/components/StyleGrid';
import { composeNarrativePrompt } from '@/core/narrative/contextComposer';
import { completeText } from '@/core/api/textGateway';
import { extractThinkingFromStream } from '@/core/compat/regexEngine';

export const WizardScreen: React.FC = () => {
  const settings = useEchoStore((s) => s.settings);
  const assets = useEchoStore((s) => s.assets);
  const prevScreen = useEchoStore((s) => s.prevScreen);
  const setScreen = useEchoStore((s) => s.setScreen);
  const saveAsset = useEchoStore((s) => s.saveAsset);
  const setImportSheetOpen = useEchoStore((s) => s.setImportSheetOpen);
  const createBookFromWizard = useEchoStore((s) => s.createBookFromWizard);
  const showToast = useEchoStore((s) => s.showToast);

  const [step, setStep] = useState(1);
  const [genre, setGenre] = useState(WIZARD_GENRES[0].name);
  const [customGenre, setCustomGenre] = useState('');
  const [worldview, setWorldview] = useState('');
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [quickCharName, setQuickCharName] = useState('');
  const [quickCharBio, setQuickCharBio] = useState('');
  const [showQuickChar, setShowQuickChar] = useState(false);

  const [title, setTitle] = useState('');
  const [styleId, setStyleId] = useState(settings.defaultStyleId);
  const [opening, setOpening] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  const [genLoading, setGenLoading] = useState(false);

  const characterAssets = assets.filter((a) => a.type === 'character');
  const effectiveGenre = customGenre.trim() || genre;

  const toggleChar = (id: string) => {
    setSelectedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleQuickAddChar = async () => {
    if (!quickCharName.trim()) {
      showToast('请输入角色姓名');
      return;
    }
    const created = await saveAsset(createQuickCharacterAsset(quickCharName, quickCharBio));
    setSelectedCharIds((prev) => [...prev, created.id]);
    setQuickCharName('');
    setQuickCharBio('');
    setShowQuickChar(false);
    showToast(`已创建角色「${created.name}」`);
  };

  const handleGenerateOpenings = async () => {
    const api =
      (settings.defaultTextApiId
        ? settings.textApis.find((a) => a.id === settings.defaultTextApiId)
        : null) ?? settings.textApis[0];
    if (!api) {
      showToast('请先在「全局设置 → API 连接池」配置文本模型');
      return;
    }
    setGenLoading(true);
    try {
      const style = settings.styles.find((s) => s.id === styleId) ?? settings.styles[0];
      const chosenChars = characterAssets.filter((c) => selectedCharIds.includes(c.id));
      const composed = composeNarrativePrompt({
        activePath: [],
        mountedAssets: chosenChars,
        memories: [],
        style,
        settings,
        task: {
          type: 'opening_candidates',
          title: title.trim() || `${effectiveGenre} · 新篇`,
          genre: effectiveGenre,
          worldview: worldview.trim() || undefined,
          characters: chosenChars,
          style,
        },
      });
      const raw = await completeText(api, composed.messages, {
        ...settings.params,
        maxTokens: 1200,
      });
      const { visible } = extractThinkingFromStream(raw, settings.engine.foldCoT);
      const jsonMatch = visible.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const arr = JSON.parse(jsonMatch[0]) as unknown[];
        const clean = arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 10).slice(0, 3);
        if (clean.length) {
          setCandidates(clean);
          setOpening(clean[0]);
          showToast(`已生成 ${clean.length} 个开篇候选`);
          return;
        }
      }
      // Fallback split by blank lines
      const fallback = visible
        .split(/\n\s*\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15)
        .slice(0, 3);
      setCandidates(fallback);
      if (fallback[0]) setOpening(fallback[0]);
    } catch (err) {
      showToast(`生成开篇失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setGenLoading(false);
    }
  };

  const handleBack = () => {
    if (step > 1) setStep((s) => s - 1);
    else setScreen(prevScreen || 'home');
  };

  const handleNext = async () => {
    if (step < 3) {
      setStep((s) => s + 1);
      return;
    }
    const finalTitle = title.trim() || `${effectiveGenre} · 新篇`;
    await createBookFromWizard({
      title: finalTitle,
      genre: effectiveGenre,
      worldview: worldview.trim() || undefined,
      charIds: selectedCharIds,
      styleId,
      apiId: settings.defaultTextApiId,
      opening,
    });
  };

  return (
    <section
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--app-bg)',
        position: 'relative',
      }}
    >
      <div className="hero-band" style={{ paddingBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <button onClick={handleBack} className="back-pill tactile">
            ← 返回
          </button>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--hero-title)' }}>
            新建故事 · {step}/3
          </span>
          <span style={{ width: 62 }} />
        </div>
        <div
          style={{
            height: 3,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.32)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${(step / 3) * 100}%`,
              background: '#FFF',
              borderRadius: 999,
              transition: 'width 0.3s var(--ease)',
            }}
          />
        </div>
      </div>

      <div
        className="no-scroll"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 18px 98px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {step === 1 && (
          <>
            <div style={{ fontSize: 17, fontWeight: 600 }}>选择世界观与题材</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {WIZARD_GENRES.map((g) => {
                const on = !customGenre.trim() && genre === g.name;
                return (
                  <button
                    key={g.name}
                    onClick={() => {
                      setGenre(g.name);
                      setCustomGenre('');
                      setStyleId(g.styleId);
                    }}
                    className={`style-card tactile ${on ? 'active' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{g.name}</span>
                      {on && (
                        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>✓</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                      {g.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="set-group-title">或自定义题材（可选）</div>
              <input
                className="field"
                placeholder="例如：废土公路 / 赛博刑侦 / 民国奇谭"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
              />
            </div>

            <div>
              <div className="set-group-title">一句话世界观背景（可选）</div>
              <textarea
                className="field"
                rows={3}
                placeholder="写下这座城市、时代或核心法则，留空则交由开篇自由展开…"
                value={worldview}
                onChange={(e) => setWorldview(e.target.value)}
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 17, fontWeight: 600 }}>主角与同行角色</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => setShowQuickChar((v) => !v)}
                  className="btn-glass tactile"
                  style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                >
                  + 快速新建
                </button>
                <button
                  onClick={() => setImportSheetOpen(true)}
                  className="btn-glass tactile"
                  style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                >
                  导入卡
                </button>
              </div>
            </div>

            {showQuickChar && (
              <div
                className="glass-card"
                style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <input
                  className="field"
                  placeholder="角色姓名"
                  value={quickCharName}
                  onChange={(e) => setQuickCharName(e.target.value)}
                />
                <textarea
                  className="field"
                  rows={2}
                  placeholder="一句话外貌与性格…"
                  value={quickCharBio}
                  onChange={(e) => setQuickCharBio(e.target.value)}
                />
                <button
                  onClick={handleQuickAddChar}
                  className="btn-primary tactile"
                  style={{ height: 36, fontSize: 12.5 }}
                >
                  保存并加入本书
                </button>
              </div>
            )}

            {characterAssets.length === 0 ? (
              <div
                className="glass-card"
                style={{
                  padding: '22px 16px',
                  textAlign: 'center',
                  borderStyle: 'dashed',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-muted)' }}>
                  资产库还没有角色卡
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--ink-faint)',
                    marginTop: 5,
                    lineHeight: 1.55,
                  }}
                >
                  可以点上方「+ 快速新建」或「导入卡」，也可以直接点下方「下一步」留白进入故事。
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {characterAssets.map((c) => {
                  const on = selectedCharIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      onClick={() => toggleChar(c.id)}
                      className={`style-card tactile ${on ? 'active' : ''}`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <AvatarCircle asset={c} size={34} />
                        {on && (
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>✓</span>
                        )}
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{c.name}</div>
                      <div
                        className="clamp-2"
                        style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.45 }}
                      >
                        {c.bio}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ fontSize: 17, fontWeight: 600 }}>书名、文风与开篇</div>
            <input
              className="field"
              placeholder="输入书名（留空将自动命名）"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <div className="set-group-title" style={{ paddingBottom: 0 }}>
              小说文风
            </div>
            <StyleGrid styles={settings.styles} activeId={styleId} onSelect={setStyleId} />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 2,
              }}
            >
              <span className="set-group-title" style={{ paddingBottom: 0 }}>
                第一章开篇
              </span>
              <button
                disabled={genLoading}
                onClick={handleGenerateOpenings}
                style={{
                  fontSize: 11.5,
                  color: 'var(--accent)',
                  fontWeight: 600,
                  opacity: genLoading ? 0.5 : 1,
                }}
              >
                {genLoading ? '正在构思 3 个开篇…' : 'AI 生成 3 个开篇候选'}
              </button>
            </div>

            {candidates.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {candidates.map((cand, idx) => {
                  const active = opening === cand;
                  return (
                    <button
                      key={idx}
                      onClick={() => setOpening(cand)}
                      className={`style-card tactile ${active ? 'active' : ''}`}
                      style={{ padding: 12 }}
                    >
                      <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                        候选开篇 {idx + 1} {active ? '✓' : ''}
                      </div>
                      <div
                        className="serif clamp-3"
                        style={{ fontSize: 12.5, lineHeight: 1.65, color: 'var(--ink)' }}
                      >
                        {cand}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <textarea
              className="field serif"
              rows={4}
              placeholder="可选：写下第一章第一段开篇，或点上方让 AI 生成候选…"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
            />
          </>
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          bottom: 'calc(22px + var(--safe-bottom))',
          zIndex: 20,
        }}
      >
        <button
          onClick={handleNext}
          className="btn-primary tactile"
          style={{ width: '100%', height: 46, fontSize: 14 }}
        >
          {step === 3 ? '开启第一章 →' : '下一步 →'}
        </button>
      </div>
    </section>
  );
};
