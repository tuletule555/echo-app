import React, { useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { AvatarCircle } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { IconRule, IconSettings, IconStyle, IconTrash, IconWorld } from '@/components/Icons';
import { makeId } from '@/core/narrative/storyTree';
import type { Asset, AssetType, LorebookEntry, RegexPlacement } from '@/types/models';

const FILTER_TABS: Array<{ key: 'all' | AssetType; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'character', label: '角色卡' },
  { key: 'worldbook', label: '世界书' },
  { key: 'preset', label: '预设' },
  { key: 'rule', label: '规则' },
];

const EDIT_SHEET_TITLES: Record<AssetType, string> = {
  character: '编辑角色卡',
  worldbook: '编辑世界书',
  preset: '编辑写作预设',
  rule: '编辑正则规则',
};

export const AssetsScreen: React.FC = () => {
  const assets = useEchoStore((s) => s.assets);
  const saveAsset = useEchoStore((s) => s.saveAsset);
  const deleteAsset = useEchoStore((s) => s.deleteAsset);
  const setScreen = useEchoStore((s) => s.setScreen);
  const setImportSheetOpen = useEchoStore((s) => s.setImportSheetOpen);
  const openConfirm = useEchoStore((s) => s.openConfirm);
  const showToast = useEchoStore((s) => s.showToast);

  const [filter, setFilter] = useState<'all' | AssetType>('all');
  const [editing, setEditing] = useState<Asset | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Editable draft fields inside detail sheet
  const [draftName, setDraftName] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftPersonality, setDraftPersonality] = useState('');
  const [draftScenario, setDraftScenario] = useState('');
  const [draftFirstMes, setDraftFirstMes] = useState('');
  const [draftAppearance, setDraftAppearance] = useState('');
  const [draftSystemPrompt, setDraftSystemPrompt] = useState('');
  const [draftPostHistory, setDraftPostHistory] = useState('');
  const [draftFindRegex, setDraftFindRegex] = useState('');
  const [draftReplaceStr, setDraftReplaceStr] = useState('');
  const [draftPlacement, setDraftPlacement] = useState<RegexPlacement[]>(['ai_output']);
  const [draftEntries, setDraftEntries] = useState<LorebookEntry[]>([]);

  const [newEntryKeys, setNewEntryKeys] = useState('');
  const [newEntryContent, setNewEntryContent] = useState('');

  const openDetail = (a: Asset) => {
    setEditing(a);
    setDraftName(a.name);
    setDraftBio(a.bio);
    setDraftDesc(a.characterData?.description ?? '');
    setDraftPersonality(a.characterData?.personality ?? '');
    setDraftScenario(a.characterData?.scenario ?? '');
    setDraftFirstMes(a.characterData?.first_mes ?? '');
    setDraftAppearance(a.characterData?.appearancePrompt ?? '');
    setDraftSystemPrompt(a.presetData?.systemPrompt ?? '');
    setDraftPostHistory(a.presetData?.postHistoryInstructions ?? '');
    setDraftFindRegex(a.ruleData?.findRegex ?? '');
    setDraftReplaceStr(a.ruleData?.replaceString ?? '');
    setDraftPlacement(a.ruleData?.placement ?? ['ai_output']);
    setDraftEntries(a.worldbookData?.entries ?? []);
    setNewEntryKeys('');
    setNewEntryContent('');
  };

  const confirmDeleteAsset = (target: Asset, e?: React.MouseEvent) => {
    e?.stopPropagation();
    openConfirm({
      title: '删除资产',
      message: `确定永久删除「${target.name}」？已挂载该资产的书目会自动解绑。`,
      okLabel: '删除',
      danger: true,
      onConfirm: () => deleteAsset(target.id),
    });
  };

  const handleSaveDetail = async () => {
    if (!editing) return;
    const next: Asset = {
      ...editing,
      name: draftName.trim() || editing.name,
      bio: draftBio.trim() || editing.bio,
    };

    if (editing.type === 'character') {
      next.characterData = {
        ...(editing.characterData ?? {
          spec: 'chara_card_v3',
          description: '',
          personality: '',
          scenario: '',
          first_mes: '',
          mes_example: '',
          system_prompt: '',
          post_history_instructions: '',
          creator_notes: '',
        }),
        description: draftDesc,
        personality: draftPersonality,
        scenario: draftScenario,
        first_mes: draftFirstMes,
        appearancePrompt: draftAppearance,
      };
    } else if (editing.type === 'worldbook') {
      next.worldbookData = {
        ...(editing.worldbookData ?? { scanDepth: 4, tokenBudget: 1600, recursiveScanning: true }),
        entries: draftEntries,
      };
      next.tag = `世界书 · ${draftEntries.length} 词条`;
    } else if (editing.type === 'preset') {
      next.presetData = {
        ...(editing.presetData ?? { systemPrompt: '' }),
        systemPrompt: draftSystemPrompt,
        postHistoryInstructions: draftPostHistory || undefined,
      };
    } else if (editing.type === 'rule') {
      next.ruleData = {
        ...(editing.ruleData ?? {
          findRegex: '',
          replaceString: '',
          trimStrings: [],
          placement: ['ai_output'],
          disabled: false,
        }),
        findRegex: draftFindRegex,
        replaceString: draftReplaceStr,
        placement: draftPlacement.length ? draftPlacement : ['ai_output'],
      };
    }

    await saveAsset(next);
    setEditing(null);
    showToast('资产已保存');
  };

  const handleQuickCreate = async (type: AssetType) => {
    const now = Date.now();
    const fresh: Asset =
      type === 'character'
        ? {
            id: makeId('c'),
            type: 'character',
            name: '新角色',
            tag: '角色卡 · 自建',
            bio: '点击补充角色外貌、性格与开场白。',
            characterData: {
              spec: 'chara_card_v3',
              description: '',
              personality: '',
              scenario: '',
              first_mes: '',
              mes_example: '',
              system_prompt: '',
              post_history_instructions: '',
              creator_notes: '',
            },
            createdAt: now,
            updatedAt: now,
          }
        : type === 'worldbook'
          ? {
              id: makeId('wb'),
              type: 'worldbook',
              name: '新世界书',
              tag: '世界书 · 0 词条',
              bio: '点击添加关键词触发词条或常驻设定。',
              worldbookData: { scanDepth: 4, tokenBudget: 1600, recursiveScanning: true, entries: [] },
              createdAt: now,
              updatedAt: now,
            }
          : type === 'preset'
            ? {
                id: makeId('pre'),
                type: 'preset',
                name: '新写作预设',
                tag: '写作预设',
                bio: '自定义系统提示词与文风约束。',
                presetData: { systemPrompt: '' },
                createdAt: now,
                updatedAt: now,
              }
            : {
                id: makeId('reg'),
                type: 'rule',
                name: '新正则规则',
                tag: '正则规则',
                bio: '自定义输入或输出正则替换规则。',
                ruleData: {
                  findRegex: '',
                  replaceString: '',
                  trimStrings: [],
                  placement: ['ai_output'],
                  disabled: false,
                },
                createdAt: now,
                updatedAt: now,
              };

    const saved = await saveAsset(fresh);
    setCreateOpen(false);
    openDetail(saved);
  };

  const list = assets.filter((a) => filter === 'all' || a.type === filter);

  return (
    <section
      className="no-scroll"
      style={{ flex: 1, overflowY: 'auto', paddingBottom: 'calc(106px + var(--safe-bottom))' }}
    >
      <div className="hero-band" style={{ paddingBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 15,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--hero-sub)' }}>
              角色卡 · 世界书 · 预设 · 规则
            </div>
            <h1
              style={{
                margin: '2px 0 0',
                fontSize: 21,
                fontWeight: 600,
                color: 'var(--hero-title)',
              }}
            >
              资产库
            </h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <button
              onClick={() => setCreateOpen(true)}
              className="back-pill tactile"
              style={{ height: 34, padding: '0 11px' }}
            >
              + 新建
            </button>
            <button
              onClick={() => setImportSheetOpen(true)}
              className="back-pill tactile"
              style={{ height: 34, padding: '0 12px' }}
            >
              导入
            </button>
            <button
              onClick={() => setScreen('settings')}
              className="top-icon-btn tactile"
              title="全局设置"
            >
              <IconSettings size={16} />
            </button>
          </div>
        </div>

        <div className="seg-track">
          {FILTER_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`seg-btn ${filter === t.key ? 'active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: '8px 18px 0' }}>
        {list.length === 0 ? (
          <div
            className="glass-card"
            style={{
              padding: '28px 18px',
              textAlign: 'center',
              borderStyle: 'dashed',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>
              暂无本地资产
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--ink-muted)',
                lineHeight: 1.6,
                maxWidth: 260,
              }}
            >
              支持直接导入 SillyTavern / Tavo 角色卡（PNG V2/V3 与 JSON）、世界书、预设与正则规则，也可手工新建。
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                onClick={() => setImportSheetOpen(true)}
                className="btn-primary tactile"
                style={{ height: 34, padding: '0 15px', fontSize: 12 }}
              >
                导入文件
              </button>
              <button
                onClick={() => setCreateOpen(true)}
                className="btn-glass tactile"
                style={{ height: 34, padding: '0 14px', fontSize: 12 }}
              >
                手工新建
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 11 }}>
            {list.map((a) => {
              const Icon =
                a.type === 'worldbook' ? IconWorld : a.type === 'preset' ? IconStyle : IconRule;
              return (
                <div
                  key={a.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDetail(a)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openDetail(a);
                    }
                  }}
                  className="glass-card tactile"
                  style={{
                    padding: 13,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    minHeight: 126,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 4,
                    }}
                  >
                    {a.type === 'character' ? (
                      <AvatarCircle asset={a} size={34} />
                    ) : (
                      <span
                        style={{
                          width: 28,
                          height: 28,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <Icon size={18} />
                      </span>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
                      <span
                        style={{
                          fontSize: 10,
                          color: 'var(--ink-faint)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {a.tag}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => confirmDeleteAsset(a, e)}
                        className="card-del-btn"
                        style={{ width: 22, height: 22 }}
                        title={`删除「${a.name}」`}
                        aria-label={`删除「${a.name}」`}
                      >
                        <IconTrash size={12.5} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: 'var(--ink)',
                        marginBottom: 4,
                      }}
                    >
                      {a.name}
                    </div>
                    <div
                      className="clamp-2"
                      style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--ink-muted)' }}
                    >
                      {a.bio}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Asset Type Picker */}
      <BottomSheet open={createOpen} title="新建资产" onClose={() => setCreateOpen(false)}>
        {(
          [
            ['character', '角色卡 (V3)', '定义角色背景、性格、开场白与生图外貌关键词'],
            ['worldbook', '世界书 (Lorebook)', '配置关键词/正则触发条目与常驻世界观设定'],
            ['preset', '写作预设', '定制全局或单书生效的叙事指令与文风偏好'],
            ['rule', '正则规则', '配置输入或输出阶段自动执行的正则清洗脚本'],
          ] as Array<[AssetType, string, string]>
        ).map(([type, title, desc]) => (
          <button
            key={type}
            onClick={() => handleQuickCreate(type)}
            className="glass-card tactile"
            style={{ padding: '13px 15px', textAlign: 'left' }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>{desc}</div>
          </button>
        ))}
      </BottomSheet>

      {/* Asset Detail & Editor Sheet */}
      <BottomSheet
        open={Boolean(editing)}
        title={editing ? EDIT_SHEET_TITLES[editing.type] : '资产详情'}
        onClose={() => setEditing(null)}
        rightAction={
          editing ? (
            <button
              onClick={() => {
                const target = editing;
                setEditing(null);
                confirmDeleteAsset(target);
              }}
              style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 500 }}
            >
              删除
            </button>
          ) : null
        }
      >
        {editing && (
          <>
            {editing.type === 'character' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <AvatarCircle asset={editing} size={44} />
                <span className="badge-default">{editing.tag}</span>
              </div>
            )}

            <div>
              <div className="set-group-title">名称</div>
              <input
                className="field"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
              />
            </div>

            <div>
              <div className="set-group-title">简介</div>
              <textarea
                className="field"
                rows={2}
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
              />
            </div>

            {editing.type === 'character' && (
              <>
                <div>
                  <div className="set-group-title">角色详细设定 (Description)</div>
                  <textarea
                    className="field"
                    rows={3}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="身份、背景、外貌与行事方式…"
                  />
                </div>
                <div>
                  <div className="set-group-title">性格特征 (Personality)</div>
                  <input
                    className="field"
                    value={draftPersonality}
                    onChange={(e) => setDraftPersonality(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">初始场景 (Scenario)</div>
                  <textarea
                    className="field"
                    rows={2}
                    value={draftScenario}
                    onChange={(e) => setDraftScenario(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">酒馆开场白 (First Message)</div>
                  <textarea
                    className="field"
                    rows={2}
                    value={draftFirstMes}
                    onChange={(e) => setDraftFirstMes(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">插画外貌关键词（用于生图自动拼装）</div>
                  <input
                    className="field"
                    value={draftAppearance}
                    onChange={(e) => setDraftAppearance(e.target.value)}
                    placeholder="例：slate-green robe, weathered umbrella, lantern light"
                  />
                </div>
              </>
            )}

            {editing.type === 'worldbook' && (
              <>
                <div className="set-group-title">词条列表 ({draftEntries.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {draftEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="glass-card"
                      style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                          {entry.constant ? '[常驻] ' : ''}
                          {entry.keys.join(' / ') || entry.comment || '未命名词条'}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div
                            onClick={() =>
                              setDraftEntries((prev) =>
                                prev.map((x) =>
                                  x.id === entry.id ? { ...x, enabled: !x.enabled } : x
                                )
                              )
                            }
                            className={`switch ${entry.enabled ? 'active' : ''}`}
                          />
                          <button
                            onClick={() =>
                              setDraftEntries((prev) => prev.filter((x) => x.id !== entry.id))
                            }
                            style={{ fontSize: 11, color: 'var(--danger)' }}
                          >
                            删
                          </button>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                        {entry.content}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="glass-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 600 }}>新增词条</div>
                  <input
                    className="field"
                    placeholder="触发关键词（逗号分隔；留空则为常驻词条）"
                    value={newEntryKeys}
                    onChange={(e) => setNewEntryKeys(e.target.value)}
                  />
                  <textarea
                    className="field"
                    rows={2}
                    placeholder="词条设定内容…"
                    value={newEntryContent}
                    onChange={(e) => setNewEntryContent(e.target.value)}
                  />
                  <button
                    onClick={() => {
                      if (!newEntryContent.trim()) return;
                      const keys = newEntryKeys
                        .split(/[,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      setDraftEntries((prev) => [
                        ...prev,
                        {
                          id: makeId('le'),
                          keys,
                          secondaryKeys: [],
                          content: newEntryContent.trim(),
                          enabled: true,
                          constant: keys.length === 0,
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
                        },
                      ]);
                      setNewEntryKeys('');
                      setNewEntryContent('');
                    }}
                    className="btn-glass tactile"
                    style={{ height: 34, fontSize: 12 }}
                  >
                    + 加入词条
                  </button>
                </div>
              </>
            )}

            {editing.type === 'preset' && (
              <>
                <div>
                  <div className="set-group-title">系统提示词 (System Prompt)</div>
                  <textarea
                    className="field"
                    rows={4}
                    value={draftSystemPrompt}
                    onChange={(e) => setDraftSystemPrompt(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">尾置约束 (Post-History Instructions)</div>
                  <textarea
                    className="field"
                    rows={2}
                    value={draftPostHistory}
                    onChange={(e) => setDraftPostHistory(e.target.value)}
                  />
                </div>
              </>
            )}

            {editing.type === 'rule' && (
              <>
                <div>
                  <div className="set-group-title">匹配正则 (Find Regex)</div>
                  <input
                    className="field"
                    placeholder="例如：/[“&quot;]([^”&quot;]+)[”&quot;]/g"
                    value={draftFindRegex}
                    onChange={(e) => setDraftFindRegex(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">替换为 (Replace String)</div>
                  <input
                    className="field"
                    placeholder="例如：「$1」"
                    value={draftReplaceStr}
                    onChange={(e) => setDraftReplaceStr(e.target.value)}
                  />
                </div>
                <div>
                  <div className="set-group-title">作用阶段</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(
                      [
                        ['ai_output', '输出正文'],
                        ['user_input', '用户输入'],
                        ['prompt_only', '提示词组装'],
                      ] as Array<[RegexPlacement, string]>
                    ).map(([pl, label]) => {
                      const on = draftPlacement.includes(pl);
                      return (
                        <button
                          key={pl}
                          onClick={() =>
                            setDraftPlacement((prev) =>
                              prev.includes(pl) ? prev.filter((x) => x !== pl) : [...prev, pl]
                            )
                          }
                          className={on ? 'btn-primary tactile' : 'btn-glass tactile'}
                          style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              onClick={handleSaveDetail}
              className="btn-primary tactile"
              style={{ height: 42, fontSize: 13, marginTop: 4 }}
            >
              保存修改
            </button>
          </>
        )}
      </BottomSheet>
    </section>
  );
};
