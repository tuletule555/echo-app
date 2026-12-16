import React, { useMemo, useState } from 'react';
import {
  createQuickCharacterAsset,
  findEmbeddedWorldbooksForChar,
  getCharEmbeddedLoreCount,
  useEchoStore,
} from '@/store/useEchoStore';
import { WIZARD_GENRES, type WizardGenreItem } from '@/db/defaults';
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
  const [selectedGenres, setSelectedGenres] = useState<string[]>([WIZARD_GENRES[0].name]);
  const [customGenre, setCustomGenre] = useState('');
  const [worldview, setWorldview] = useState('');
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [quickCharName, setQuickCharName] = useState('');
  const [quickCharBio, setQuickCharBio] = useState('');
  const [showQuickChar, setShowQuickChar] = useState(false);

  const [title, setTitle] = useState('');
  const [styleId, setStyleId] = useState(settings.defaultStyleId);
  const [selectedPresetAssetIds, setSelectedPresetAssetIds] = useState<string[]>([]);
  const [adultMode, setAdultMode] = useState(false);
  const [opening, setOpening] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  const [genLoading, setGenLoading] = useState(false);

  const characterAssets = assets.filter((a) => a.type === 'character');
  const importedPresetAssets = assets.filter((a) => a.type === 'preset');

  const classicGenres = useMemo(
    () => WIZARD_GENRES.filter((g) => g.group === 'classic'),
    []
  );
  const quirkyGenres = useMemo(
    () => WIZARD_GENRES.filter((g) => g.group === 'quirky'),
    []
  );
  const adultGenres = useMemo(
    () => (settings.isAdult ? WIZARD_GENRES.filter((g) => g.group === 'adult') : []),
    [settings.isAdult]
  );

  // Filter presets strictly by global 18+ gate AND per-book adultMode toggle
  const generalPresets = useMemo(
    () => settings.styles.filter((s) => !s.adultOnly),
    [settings.styles]
  );
  const showAdultPresets = Boolean(settings.isAdult && adultMode);
  const adultPresets = useMemo(
    () => (showAdultPresets ? settings.styles.filter((s) => Boolean(s.adultOnly)) : []),
    [settings.styles, showAdultPresets]
  );

  // Auto-resolve effective genre string from multi-selected tags + optional custom genre
  const visibleSelectedGenres = selectedGenres.filter((name) => {
    const meta = WIZARD_GENRES.find((g) => g.name === name);
    return !meta?.adultOnly || settings.isAdult;
  });
  const effectiveGenre = useMemo(() => {
    const parts = [...visibleSelectedGenres];
    if (customGenre.trim()) parts.push(customGenre.trim());
    return parts.length ? parts.join(' · ') : '自由题材';
  }, [visibleSelectedGenres, customGenre]);

  // Auto-linked embedded worldbooks for currently checked characters
  const linkedWorldbooks = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ id: string; name: string; count: number }> = [];
    for (const cid of selectedCharIds) {
      const charAsset = characterAssets.find((c) => c.id === cid);
      if (!charAsset) continue;
      const wbs = findEmbeddedWorldbooksForChar(charAsset, assets);
      for (const wb of wbs) {
        if (!seen.has(wb.id)) {
          seen.add(wb.id);
          out.push({
            id: wb.id,
            name: wb.name,
            count: wb.worldbookData?.entries.length ?? 0,
          });
        }
      }
    }
    return out;
  }, [selectedCharIds, characterAssets, assets]);

  const toggleGenreTag = (item: WizardGenreItem) => {
    setSelectedGenres((prev) => {
      const exists = prev.includes(item.name);
      if (exists) {
        return prev.filter((x) => x !== item.name);
      }
      if (item.adultOnly && settings.isAdult) {
        setAdultMode(true);
      }
      if (prev.length === 0) {
        setStyleId(item.styleId);
      }
      return [...prev, item.name];
    });
  };

  const toggleChar = (id: string) => {
    setSelectedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePresetAsset = (id: string) => {
    setSelectedPresetAssetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectBuiltinPreset = (id: string) => {
    setStyleId(id);
    const found = settings.styles.find((s) => s.id === id);
    if (found?.adultOnly && settings.isAdult) {
      setAdultMode(true);
    }
  };

  const handleToggleAdultMode = () => {
    setAdultMode((prev) => {
      const next = !prev;
      if (!next) {
        const cur = settings.styles.find((s) => s.id === styleId);
        if (cur?.adultOnly) {
          setStyleId(generalPresets[0]?.id ?? 'st-cinematic');
        }
      }
      return next;
    });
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

  const effectiveStyle = useMemo(() => {
    const found = settings.styles.find((s) => s.id === styleId);
    if (found && (!found.adultOnly || showAdultPresets)) return found;
    return generalPresets[0] ?? settings.styles[0];
  }, [settings.styles, styleId, showAdultPresets, generalPresets]);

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
      const chosenChars = characterAssets.filter((c) => selectedCharIds.includes(c.id));
      const chosenWorldbooks = assets.filter((a) =>
        linkedWorldbooks.some((lw) => lw.id === a.id)
      );
      const chosenPresets = importedPresetAssets.filter((p) =>
        selectedPresetAssetIds.includes(p.id)
      );
      const composed = composeNarrativePrompt({
        activePath: [],
        mountedAssets: [...chosenChars, ...chosenWorldbooks, ...chosenPresets],
        memories: [],
        style: effectiveStyle,
        settings: {
          ...settings,
          isAdult: Boolean(settings.isAdult && adultMode),
        },
        task: {
          type: 'opening_candidates',
          title: title.trim() || `${effectiveGenre} · 新篇`,
          genre: effectiveGenre,
          worldview: worldview.trim() || undefined,
          characters: chosenChars,
          style: effectiveStyle,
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
        const clean = arr
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 10)
          .slice(0, 3);
        if (clean.length) {
          setCandidates(clean);
          setOpening(clean[0]);
          showToast(`已生成 ${clean.length} 个开篇候选`);
          return;
        }
      }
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
    const baseName = visibleSelectedGenres[0] || customGenre.trim() || '新故事';
    const finalTitle = title.trim() || `${baseName} · 新篇`;
    await createBookFromWizard({
      title: finalTitle,
      genre: effectiveGenre,
      worldview: worldview.trim() || undefined,
      charIds: selectedCharIds,
      presetAssetIds: selectedPresetAssetIds,
      styleId: effectiveStyle.id,
      adultMode: Boolean(settings.isAdult && adultMode),
      apiId: settings.defaultTextApiId,
      opening,
    });
  };

  const renderGenreGrid = (items: WizardGenreItem[]) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
      {items.map((g) => {
        const on = selectedGenres.includes(g.name);
        return (
          <button
            key={g.name}
            type="button"
            onClick={() => toggleGenreTag(g)}
            className={`style-card tactile ${on ? 'active' : ''}`}
            style={{ padding: '11px 12px', gap: 4 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{g.name}</span>
              {on && (
                <span style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 12 }}>✓</span>
              )}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.4 }}>
              {g.desc}
            </div>
          </button>
        );
      })}
    </div>
  );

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
        className="no-scroll scroll-col"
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
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 17, fontWeight: 600 }}>选择世界观与题材</div>
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>支持多选叠加</span>
            </div>

            {visibleSelectedGenres.length > 0 && (
              <div
                className="glass-card"
                style={{
                  padding: '9px 12px',
                  fontSize: 11.5,
                  color: 'var(--accent)',
                  fontWeight: 500,
                  lineHeight: 1.5,
                }}
              >
                已选组合：{effectiveGenre}
              </div>
            )}

            <div>
              <div className="set-group-title">热门题材</div>
              {renderGenreGrid(classicGenres)}
            </div>

            <div>
              <div className="set-group-title">脑洞 / 猎奇 / 奇葩设定</div>
              {renderGenreGrid(quirkyGenres)}
            </div>

            {settings.isAdult && adultGenres.length > 0 && (
              <div>
                <div className="set-group-title" style={{ color: 'var(--accent)' }}>
                  成人限定与复杂取向 (18+)
                </div>
                {renderGenreGrid(adultGenres)}
              </div>
            )}

            <div>
              <div className="set-group-title">补充或自定义题材（可选）</div>
              <input
                className="field"
                placeholder="例如：废土公路 / 赛博刑侦 / 任意自定义标签"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
              />
            </div>

            <div>
              <div className="set-group-title">一句话世界观背景（可选）</div>
              <textarea
                className="field"
                rows={3}
                style={{ minHeight: 84 }}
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

            {linkedWorldbooks.length > 0 && (
              <div
                className="glass-card"
                style={{
                  padding: '10px 13px',
                  fontSize: 11.5,
                  color: 'var(--accent)',
                  lineHeight: 1.55,
                  borderColor: 'var(--accent)',
                }}
              >
                已自动联动开启 {linkedWorldbooks.length} 本角色内嵌世界书：
                {linkedWorldbooks.map((w) => `「${w.name}」`).join('、')}
              </div>
            )}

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
                  style={{ minHeight: 68 }}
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
                  const loreCount = getCharEmbeddedLoreCount(c, assets);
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
                      {loreCount > 0 && (
                        <span className="badge-default" style={{ alignSelf: 'flex-start' }}>
                          内嵌世界书 · {loreCount} 词条
                        </span>
                      )}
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
            <div style={{ fontSize: 17, fontWeight: 600 }}>书名、写作预设与开篇</div>
            <input
              className="field"
              placeholder="输入书名（留空将自动命名）"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            {settings.isAdult && (
              <div
                className="glass-card"
                style={{
                  padding: '13px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>本书开启成人向描写 (18+)</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3, lineHeight: 1.45 }}>
                    {adultMode
                      ? '已开启：已解锁下方成人向写作预设与亲密感官描写'
                      : '当前为全年龄模式，开启后才会显示成人向写作预设'}
                  </div>
                </div>
                <div
                  onClick={handleToggleAdultMode}
                  className={`switch ${adultMode ? 'active' : ''}`}
                />
              </div>
            )}

            {importedPresetAssets.length > 0 && (
              <div>
                <div className="set-group-title">已导入的自定义写作预设（可叠加）</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {importedPresetAssets.map((pre) => {
                    const on = selectedPresetAssetIds.includes(pre.id);
                    return (
                      <button
                        key={pre.id}
                        type="button"
                        onClick={() => togglePresetAsset(pre.id)}
                        className={on ? 'btn-primary tactile' : 'btn-glass tactile'}
                        style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                      >
                        {on ? '✓ ' : '+ '}
                        {pre.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="set-group-title">内置精细写作预设</div>
              <StyleGrid
                styles={generalPresets}
                activeId={effectiveStyle.id}
                onSelect={handleSelectBuiltinPreset}
              />
            </div>

            {showAdultPresets && adultPresets.length > 0 && (
              <div>
                <div className="set-group-title" style={{ color: 'var(--accent)' }}>
                  成人向写作预设 (18+)
                </div>
                <StyleGrid
                  styles={adultPresets}
                  activeId={effectiveStyle.id}
                  onSelect={handleSelectBuiltinPreset}
                />
              </div>
            )}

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
              style={{ minHeight: 116 }}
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
