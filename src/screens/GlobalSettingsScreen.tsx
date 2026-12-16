import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import {
  DETAIL_LEVEL_OPTIONS,
  getThemeMeta,
  READING_THEMES,
  THEMES,
} from '@/db/defaults';
import {
  getImageProvider,
  getTextProvider,
  IMAGE_PROVIDERS,
  TEXT_PROVIDERS,
} from '@/core/api/providers';
import { fetchAvailableTextModels, pingTextApi } from '@/core/api/textGateway';
import { pingImageApi } from '@/core/api/imageGateway';
import { formatWordCount, makeId } from '@/core/narrative/storyTree';
import { BottomSheet } from '@/components/BottomSheet';
import { GlassSelect, SearchableModelSelect } from '@/components/GlassSelect';
import type { GlassSelectOption } from '@/components/GlassSelect';
import {
  IconApi,
  IconBasic,
  IconBook,
  IconChevron,
  IconData,
  IconPersona,
  IconTheme,
} from '@/components/Icons';
import type {
  DetailLevel,
  EngineSettings,
  ImageApiConfig,
  ImageProtocol,
  ReadingThemeId,
  TextApiConfig,
  TextProtocol,
  UserPersona,
} from '@/types/models';

type GlobalSubId = null | 'api' | 'basic' | 'persona' | 'theme' | 'data';

interface ApiFormDraft {
  id: string | null;
  kind: 'text' | 'image';
  name: string;
  provider: string;
  protocol: string;
  url: string;
  overrideUrl: boolean;
  key: string;
  model: string;
  latency: string;
  ok: boolean;
}

function maskKey(k: string): string {
  if (!k) return '未填写密钥';
  if (k.length <= 10) return '••••••';
  return `${k.slice(0, 6)}••••${k.slice(-4)}`;
}

export const GlobalSettingsScreen: React.FC = () => {
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const bookStats = useEchoStore((s) => s.bookStats);
  const prevScreen = useEchoStore((s) => s.prevScreen);
  const settingsInitialSub = useEchoStore((s) => s.settingsInitialSub);

  const setScreen = useEchoStore((s) => s.setScreen);
  const setInSubTier = useEchoStore((s) => s.setInSubTier);
  const setTheme = useEchoStore((s) => s.setTheme);
  const updateSettings = useEchoStore((s) => s.updateSettings);
  const openConfirm = useEchoStore((s) => s.openConfirm);
  const showToast = useEchoStore((s) => s.showToast);
  const exportBook = useEchoStore((s) => s.exportBook);
  const exportFullBackup = useEchoStore((s) => s.exportFullBackup);
  const restoreBackupFile = useEchoStore((s) => s.restoreBackupFile);
  const clearAllLocalData = useEchoStore((s) => s.clearAllLocalData);

  const [sub, setSub] = useState<GlobalSubId>((settingsInitialSub as GlobalSubId) ?? null);
  const [apiTab, setApiTab] = useState<'text' | 'image'>('text');
  const [apiForm, setApiForm] = useState<ApiFormDraft | null>(null);
  const [providerSheetOpen, setProviderSheetOpen] = useState(false);
  const [liveModels, setLiveModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelFetchHint, setModelFetchHint] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const lastFetchSigRef = useRef<string>('');
  const fetchSeqRef = useRef<number>(0);

  useEffect(() => {
    setInSubTier(Boolean(sub));
    return () => setInSubTier(false);
  }, [sub, setInSubTier]);

  // Persona editor
  const [editingPersona, setEditingPersona] = useState<UserPersona | null>(null);
  const [pName, setPName] = useState('');
  const [pBio, setPBio] = useState('');

  // Book export sheet
  const [exportTargetBookId, setExportTargetBookId] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const activePersona = settings.personas.find((p) => p.active) ?? settings.personas[0];
  const curThemeMeta = getThemeMeta(settings.theme);

  const openApiEditor = (kind: 'text' | 'image', existing?: TextApiConfig | ImageApiConfig) => {
    setLiveModels([]);
    setModelFetchHint(null);
    lastFetchSigRef.current = '';
    const list = kind === 'text' ? settings.textApis : settings.imageApis;
    if (existing) {
      const prov =
        kind === 'text'
          ? getTextProvider(existing.provider)
          : getImageProvider(existing.provider);
      setApiForm({
        id: existing.id,
        kind,
        name: existing.name,
        provider: existing.provider,
        protocol: existing.protocol,
        url: existing.url,
        overrideUrl: prov.needUrl || (Boolean(existing.url) && existing.url !== prov.defaultUrl),
        key: existing.key,
        model: existing.model,
        latency: existing.latency,
        ok: existing.ok,
      });
    } else {
      const defProv = kind === 'text' ? TEXT_PROVIDERS[0] : IMAGE_PROVIDERS[0];
      setApiForm({
        id: null,
        kind,
        name: `${defProv.name.split(' ')[0]} ${list.length + 1}`,
        provider: defProv.id,
        protocol: defProv.defaultProtocol,
        url: defProv.defaultUrl,
        overrideUrl: defProv.needUrl,
        key: '',
        model: defProv.models[0] || '',
        latency: '未测速',
        ok: false,
      });
    }
  };

  const handleSaveApiForm = async () => {
    if (!apiForm) return;
    if (apiForm.kind === 'text') {
      const prov = getTextProvider(apiForm.provider);
      const item: TextApiConfig = {
        id: apiForm.id || makeId('api'),
        provider: apiForm.provider,
        protocol: (apiForm.protocol as TextProtocol) || 'auto',
        name: apiForm.name.trim() || prov.name,
        url: (apiForm.url || prov.defaultUrl).trim(),
        key: apiForm.key.trim(),
        model: apiForm.model.trim() || prov.models[0] || 'gpt-4o',
        latency: apiForm.id ? apiForm.latency : '未测速',
        ok: apiForm.id ? apiForm.ok : false,
      };
      await updateSettings((s) => {
        const nextList = apiForm.id
          ? s.textApis.map((a) => (a.id === item.id ? item : a))
          : [...s.textApis, item];
        return {
          ...s,
          textApis: nextList,
          defaultTextApiId: s.defaultTextApiId ?? item.id,
        };
      });
    } else {
      const prov = getImageProvider(apiForm.provider);
      const item: ImageApiConfig = {
        id: apiForm.id || makeId('img'),
        provider: apiForm.provider,
        protocol: (apiForm.protocol as ImageProtocol) || 'auto',
        name: apiForm.name.trim() || prov.name,
        url: (apiForm.url || prov.defaultUrl).trim(),
        key: apiForm.key.trim(),
        model: apiForm.model.trim() || prov.models[0] || 'flux-pro-1.1',
        latency: apiForm.id ? apiForm.latency : '未测速',
        ok: apiForm.id ? apiForm.ok : false,
      };
      await updateSettings((s) => {
        const nextList = apiForm.id
          ? s.imageApis.map((a) => (a.id === item.id ? item : a))
          : [...s.imageApis, item];
        return {
          ...s,
          imageApis: nextList,
          defaultImageApiId: s.defaultImageApiId ?? item.id,
        };
      });
    }
    setApiForm(null);
    showToast('已保存 API 连接');
  };

  const handlePing = async (kind: 'text' | 'image', id: string) => {
    setPingingId(id);
    try {
      if (kind === 'text') {
        const api = settings.textApis.find((a) => a.id === id);
        if (!api) return;
        const res = await pingTextApi(api);
        await updateSettings((s) => ({
          ...s,
          textApis: s.textApis.map((a) =>
            a.id === id
              ? { ...a, ok: res.ok, latency: res.latencyLabel, lastTestedAt: Date.now() }
              : a
          ),
        }));
        showToast(res.ok ? `连通正常 · ${res.latencyLabel}` : `测速失败：${res.error || res.latencyLabel}`);
      } else {
        const api = settings.imageApis.find((a) => a.id === id);
        if (!api) return;
        const res = await pingImageApi(api);
        await updateSettings((s) => ({
          ...s,
          imageApis: s.imageApis.map((a) =>
            a.id === id
              ? { ...a, ok: res.ok, latency: res.latencyLabel, lastTestedAt: Date.now() }
              : a
          ),
        }));
        showToast(res.ok ? `连通正常 · ${res.latencyLabel}` : `测速失败：${res.error || res.latencyLabel}`);
      }
    } finally {
      setPingingId(null);
    }
  };

  const autoFetchModels = useCallback(
    async (draft: ApiFormDraft | null, force = false) => {
      if (!draft) return;
      if (draft.kind === 'image') {
        setLiveModels([]);
        setModelFetchHint(null);
        return;
      }
      const trimmedUrl = draft.url.trim();
      const trimmedKey = draft.key.trim();
      const isLocal = draft.provider === 'ollama';
      const ready = Boolean(trimmedUrl) && (isLocal || trimmedKey.length >= 6);
      if (!ready) {
        setLiveModels([]);
        setModelFetchHint(null);
        return;
      }

      const sig = `${draft.provider}|${draft.protocol}|${trimmedUrl}|${trimmedKey}`;
      if (!force && lastFetchSigRef.current === sig) return;

      const seq = ++fetchSeqRef.current;
      setFetchingModels(true);
      setModelFetchHint(null);
      try {
        const tempApi: TextApiConfig = {
          id: 'probe',
          provider: draft.provider,
          protocol: (draft.protocol as TextProtocol) || 'auto',
          name: draft.name,
          url: trimmedUrl,
          key: trimmedKey,
          model: draft.model,
          latency: '',
          ok: false,
        };
        const models = await fetchAvailableTextModels(tempApi);
        if (seq !== fetchSeqRef.current) return;
        lastFetchSigRef.current = sig;
        setLiveModels(models);
        setModelFetchHint(null);
      } catch {
        if (seq !== fetchSeqRef.current) return;
        setLiveModels([]);
        setModelFetchHint('自动拉取未成功，已展示常用模型（可搜索或直接输入）');
      } finally {
        if (seq === fetchSeqRef.current) {
          setFetchingModels(false);
        }
      }
    },
    []
  );

  // Automatically fetch model list whenever provider / protocol / Base URL / API key updates
  useEffect(() => {
    if (!apiForm) return;
    const timer = window.setTimeout(() => {
      autoFetchModels(apiForm, false);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [
    apiForm?.kind,
    apiForm?.provider,
    apiForm?.protocol,
    apiForm?.url,
    apiForm?.key,
    autoFetchModels,
  ]);

  const row = (icon: React.ReactNode, title: string, value: string, target: GlobalSubId) => (
    <button onClick={() => setSub(target)} className="set-row">
      <span className="set-icon">{icon}</span>
      <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
        {title}
      </span>
      <span
        style={{
          fontSize: 12,
          color: 'var(--ink-muted)',
          maxWidth: 148,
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

  const subTitleMap: Record<Exclude<GlobalSubId, null>, string> = {
    api: 'API 连接池',
    basic: '基础设置',
    persona: '用户人设',
    theme: '外观与阅读主题',
    data: '数据与备份',
  };

  const currentProviders = apiForm?.kind === 'image' ? IMAGE_PROVIDERS : TEXT_PROVIDERS;
  const selectedProvMeta = apiForm
    ? apiForm.kind === 'image'
      ? getImageProvider(apiForm.provider)
      : getTextProvider(apiForm.provider)
    : null;

  const protocolOptions: GlassSelectOption[] = useMemo(
    () =>
      apiForm?.kind === 'image'
        ? [
            { value: 'auto', label: '自动检测', desc: '按服务商或接口地址自动匹配' },
            { value: 'openai', label: 'OpenAI 兼容', desc: '/images/generations' },
            { value: 'seedream', label: '即梦 Seedream', desc: '火山引擎 / Ark 图像协议' },
            { value: 'flux', label: 'Black Forest Labs (Flux)' },
            { value: 'imagen', label: 'Google Imagen' },
            { value: 'comfyui', label: 'ComfyUI', desc: '本地生图工作流' },
          ]
        : [
            { value: 'auto', label: '自动检测', desc: '按接口地址与密钥自动识别' },
            { value: 'openai', label: 'OpenAI 兼容', desc: 'Chat Completions / 通用中转站' },
            { value: 'anthropic', label: 'Anthropic', desc: 'Claude Messages 协议' },
            { value: 'gemini', label: 'Gemini', desc: 'Google GenerateContent 协议' },
          ],
    [apiForm?.kind]
  );

  const mergedModelOptions = useMemo(() => {
    const preset = selectedProvMeta?.models ?? [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of [...liveModels, ...preset]) {
      const cleaned = m.trim();
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
    if (apiForm?.model.trim() && !seen.has(apiForm.model.trim())) {
      out.unshift(apiForm.model.trim());
    }
    return out;
  }, [liveModels, selectedProvMeta?.models, apiForm?.model]);

  const exportTargetBook = exportTargetBookId
    ? books.find((b) => b.id === exportTargetBookId) ?? null
    : null;

  return (
    <section className="tier-screen">
      {/* Level 1 */}
      <div
        className={`tier-l1 no-scroll ${sub ? 'pushed' : ''}`}
        style={{ paddingBottom: 'calc(44px + var(--safe-bottom))' }}
      >
        <div className="hero-band" style={{ paddingBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button onClick={() => setScreen(prevScreen || 'home')} className="back-pill tactile">
              ← 返回
            </button>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--hero-title)' }}>
              全局设置
            </span>
            <span style={{ width: 62 }} />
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
            <div className="set-group-title">连接与创作</div>
            <div className="glass-card" style={{ overflow: 'hidden' }}>
              {row(
                <IconApi />,
                'API 连接池',
                `文本 ${settings.textApis.length} · 生图 ${settings.imageApis.length}`,
                'api'
              )}
              {row(
                <IconBasic />,
                '基础设置',
                `${settings.isAdult ? '18+ 已解锁' : '未成年保护'} · 温度 ${settings.params.temp}`,
                'basic'
              )}
              {row(<IconPersona />, '用户人设 (Personas)', activePersona?.name || '未设置', 'persona')}
            </div>
          </div>

          <div>
            <div className="set-group-title">外观与存储</div>
            <div className="glass-card" style={{ overflow: 'hidden' }}>
              {row(<IconTheme />, '外观与阅读主题', curThemeMeta.shortName, 'theme')}
              {row(<IconData />, '数据与备份', '按小说导出 · 本地备份', 'data')}
            </div>
          </div>
        </div>
      </div>

      {/* Level 2 */}
      <div className={`tier-l2 ${sub ? 'open' : ''}`}>
        <div className="sub-header">
          <button
            onClick={() => {
              setSub(null);
              setApiForm(null);
            }}
            className="back-pill tactile"
            style={{ height: 30, padding: '0 10px' }}
          >
            ‹ 全局设置
          </button>
          <span style={{ fontSize: 14.5, fontWeight: 600 }}>
            {sub ? subTitleMap[sub] : ''}
          </span>
          <div style={{ minWidth: 62, textAlign: 'right' }}>
            {sub === 'api' && (
              <button
                onClick={() => openApiEditor(apiTab)}
                style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}
              >
                + 添加
              </button>
            )}
            {sub === 'persona' && (
              <button
                onClick={() => {
                  const fresh: UserPersona = {
                    id: makeId('p'),
                    name: '新身份',
                    bio: '',
                    active: false,
                  };
                  setEditingPersona(fresh);
                  setPName(fresh.name);
                  setPBio(fresh.bio);
                }}
                style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}
              >
                + 新增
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
          {/* API Connection Pool */}
          {sub === 'api' && (() => {
            const isText = apiTab === 'text';
            const list = isText ? settings.textApis : settings.imageApis;
            const defId = isText ? settings.defaultTextApiId : settings.defaultImageApiId;

            return (
              <>
                <div className="seg-track">
                  <button
                    onClick={() => setApiTab('text')}
                    className={`seg-btn ${isText ? 'active' : ''}`}
                  >
                    文本模型 ({settings.textApis.length})
                  </button>
                  <button
                    onClick={() => setApiTab('image')}
                    className={`seg-btn ${!isText ? 'active' : ''}`}
                  >
                    生图模型 ({settings.imageApis.length})
                  </button>
                </div>

                {list.length === 0 ? (
                  <div
                    className="glass-card"
                    style={{
                      padding: '24px 16px',
                      textAlign: 'center',
                      borderStyle: 'dashed',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                      暂无{isText ? '文本' : '生图'} API 连接
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                      纯本地 BYOK 密钥存储，支持 OpenAI 兼容 / Anthropic / Gemini / 中转站 / 本地模型。
                    </div>
                    <button
                      onClick={() => openApiEditor(apiTab)}
                      className="btn-primary tactile"
                      style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
                    >
                      + 添加{isText ? '文本' : '生图'} API
                    </button>
                  </div>
                ) : (
                  list.map((a) => {
                    const isDef = a.id === defId;
                    const pinging = pingingId === a.id;
                    return (
                      <div
                        key={a.id}
                        className="glass-card"
                        style={{
                          padding: '14px 15px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: a.ok ? 'var(--ok)' : 'var(--ink-faint)',
                                flexShrink: 0,
                              }}
                            />
                            <span
                              style={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {a.name}
                            </span>
                            {isDef && <span className="badge-default">默认</span>}
                          </div>
                          <span
                            style={{
                              fontSize: 11.5,
                              color: 'var(--accent)',
                              fontWeight: 500,
                              flexShrink: 0,
                            }}
                          >
                            {pinging ? '测速中…' : a.latency}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                          {a.model} · {maskKey(a.key)}
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 7,
                            paddingTop: 2,
                            flexWrap: 'wrap',
                          }}
                        >
                          {isDef ? (
                            <button
                              disabled
                              className="btn-glass"
                              style={{ height: 28, padding: '0 10px', fontSize: 11, opacity: 0.5 }}
                            >
                              已设为默认
                            </button>
                          ) : (
                            <button
                              onClick={async () => {
                                await updateSettings((s) =>
                                  isText
                                    ? { ...s, defaultTextApiId: a.id }
                                    : { ...s, defaultImageApiId: a.id }
                                );
                                showToast('已设为全局默认接口');
                              }}
                              className="btn-primary tactile"
                              style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                            >
                              设为默认
                            </button>
                          )}
                          <button
                            disabled={pinging}
                            onClick={() => handlePing(apiTab, a.id)}
                            className="btn-glass tactile"
                            style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                          >
                            {pinging ? '测速中' : '测速'}
                          </button>
                          <button
                            onClick={() => openApiEditor(apiTab, a)}
                            className="btn-glass tactile"
                            style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                          >
                            编辑
                          </button>
                          <button
                            onClick={() =>
                              openConfirm({
                                title: '删除 API 连接',
                                message: `确定删除「${a.name}」？`,
                                okLabel: '删除',
                                danger: true,
                                onConfirm: async () => {
                                  await updateSettings((s) => {
                                    if (isText) {
                                      const next = s.textApis.filter((x) => x.id !== a.id);
                                      return {
                                        ...s,
                                        textApis: next,
                                        defaultTextApiId:
                                          s.defaultTextApiId === a.id
                                            ? (next[0]?.id ?? null)
                                            : s.defaultTextApiId,
                                      };
                                    }
                                    const next = s.imageApis.filter((x) => x.id !== a.id);
                                    return {
                                      ...s,
                                      imageApis: next,
                                      defaultImageApiId:
                                        s.defaultImageApiId === a.id
                                          ? (next[0]?.id ?? null)
                                          : s.defaultImageApiId,
                                    };
                                  });
                                  showToast('已删除连接');
                                },
                              })
                            }
                            style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--danger)' }}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            );
          })()}

          {/* Basic Settings */}
          {sub === 'basic' && (
            <>
              <div className="set-group-title" style={{ paddingBottom: 0 }}>
                成年内容模式 (18+)
              </div>
              <div
                className="glass-card"
                style={{
                  padding: '14px 15px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    我已满 18 周岁，允许解锁成人向/复杂题材
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--ink-muted)',
                      lineHeight: 1.5,
                      marginTop: 4,
                    }}
                  >
                    {settings.isAdult
                      ? '成年模式已开启：已解锁 ABO / BL / GL / 人兽 / 双性等复杂题材、成人向写作预设与单书成人向开关'
                      : '未成年保护已开启：隐藏复杂成人向题材与成人向写作预设，自动过滤亲密与限制级内容'}
                  </div>
                </div>
                <div
                  onClick={() => {
                    if (!settings.isAdult) {
                      openConfirm({
                        title: '成年内容确认 (18+)',
                        message:
                          '开启后将解除应用侧未成年内容限制，允许解锁成人向与亲密剧情。请确认您已满 18 周岁。',
                        okLabel: '确认已满 18 周岁',
                        onConfirm: async () => {
                          await updateSettings((s) => ({ ...s, isAdult: true }));
                          showToast('已开启成年模式 (18+)');
                        },
                      });
                    } else {
                      updateSettings((s) => ({ ...s, isAdult: false }));
                      showToast('已开启未成年保护');
                    }
                  }}
                  className={`switch ${settings.isAdult ? 'active' : ''}`}
                />
              </div>

              <div className="set-group-title" style={{ paddingTop: 4, paddingBottom: 0 }}>
                默认生成参数
              </div>
              <div
                className="glass-card"
                style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: 'var(--ink-muted)' }}>Temperature</span>
                    <span style={{ fontWeight: 600 }}>{settings.params.temp}</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={0.2}
                    max={1.5}
                    step={0.02}
                    value={settings.params.temp}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        params: { ...s.params, temp: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: 'var(--ink-muted)' }}>Top-P</span>
                    <span style={{ fontWeight: 600 }}>{settings.params.topP}</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={0.5}
                    max={1.0}
                    step={0.02}
                    value={settings.params.topP}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        params: { ...s.params, topP: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: 'var(--ink-muted)' }}>Context 上下文窗口</span>
                    <span style={{ fontWeight: 600 }}>{settings.params.contextK}K</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={8}
                    max={128}
                    step={8}
                    value={settings.params.contextK}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        params: { ...s.params, contextK: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: 'var(--ink-muted)' }}>Max Tokens</span>
                    <span style={{ fontWeight: 600 }}>{settings.params.maxTokens}</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={512}
                    max={8192}
                    step={256}
                    value={settings.params.maxTokens}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        params: { ...s.params, maxTokens: Number(e.target.value) },
                      }))
                    }
                  />
                </div>

                {(
                  [
                    ['foldCoT', 'CoT 思考链折叠', '流式自动折叠模型内部 <think> 推理标签'],
                    ['antiSlop', 'Anti-Slop 去 AI 味', '抑制高频套话与冗余副词'],
                  ] as Array<[keyof EngineSettings, string, string]>
                ).map(([k, title, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 6,
                      borderTop: '0.5px solid var(--divider)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 500 }}>{title}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{desc}</div>
                    </div>
                    <div
                      onClick={() =>
                        updateSettings((s) => ({
                          ...s,
                          engine: { ...s.engine, [k]: !s.engine[k] },
                        }))
                      }
                      className={`switch ${settings.engine[k] ? 'active' : ''}`}
                    />
                  </div>
                ))}
              </div>

              <div className="set-group-title" style={{ paddingTop: 4, paddingBottom: 0 }}>
                小说篇幅与描写详细度
              </div>
              {(() => {
                const targetWords = settings.engine.targetWordCount ?? 600;
                const detailLevel: DetailLevel = settings.engine.detailLevel ?? 'balanced';
                const activeDetailMeta =
                  DETAIL_LEVEL_OPTIONS.find((d) => d.id === detailLevel) ?? DETAIL_LEVEL_OPTIONS[1];
                return (
                  <div
                    className="glass-card"
                    style={{
                      padding: '14px 15px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          marginBottom: 6,
                        }}
                      >
                        <span style={{ color: 'var(--ink-muted)' }}>每次生成大致字数</span>
                        <span style={{ fontWeight: 600, color: 'var(--accent)' }}>
                          约 {targetWords} 字
                        </span>
                      </div>
                      <input
                        type="range"
                        className="glass-range"
                        min={200}
                        max={2500}
                        step={100}
                        value={targetWords}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            engine: { ...s.engine, targetWordCount: Number(e.target.value) },
                          }))
                        }
                      />
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        {[300, 600, 1000, 1800].map((wc) => (
                          <button
                            key={wc}
                            type="button"
                            onClick={() =>
                              updateSettings((s) => ({
                                ...s,
                                engine: { ...s.engine, targetWordCount: wc },
                              }))
                            }
                            className={
                              targetWords === wc ? 'btn-primary tactile' : 'btn-glass tactile'
                            }
                            style={{ flex: 1, height: 26, fontSize: 11 }}
                          >
                            {wc}字
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ paddingTop: 10, borderTop: '0.5px solid var(--divider)' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          marginBottom: 7,
                        }}
                      >
                        <span style={{ color: 'var(--ink-muted)' }}>描写详细程度</span>
                        <span style={{ fontWeight: 600 }}>{activeDetailMeta.label}</span>
                      </div>
                      <div className="seg-track">
                        {DETAIL_LEVEL_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateSettings((s) => ({
                                ...s,
                                engine: { ...s.engine, detailLevel: opt.id },
                              }))
                            }
                            className={`seg-btn ${detailLevel === opt.id ? 'active' : ''}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--ink-muted)',
                          marginTop: 6,
                          lineHeight: 1.45,
                        }}
                      >
                        {activeDetailMeta.desc}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="set-group-title" style={{ paddingTop: 4, paddingBottom: 0 }}>
                叙事与记忆引擎
              </div>
              <div
                className="glass-card"
                style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                    <span style={{ color: 'var(--ink-muted)' }}>世界书扫描深度</span>
                    <span style={{ fontWeight: 600 }}>{settings.engine.loreDepth} 层</span>
                  </div>
                  <input
                    type="range"
                    className="glass-range"
                    min={1}
                    max={8}
                    step={1}
                    value={settings.engine.loreDepth}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        engine: { ...s.engine, loreDepth: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                {(
                  [
                    ['autoChoices', '续写后自动生成剧情选项', '开启后每次续写完给出 3 个选项；关闭后需点击按钮生成'],
                    ['autoSummary', '自动章节摘要', '每推进数段后台自动沉淀长期记忆线索'],
                    ['macroCompat', '酒馆正则宏 {{user}}/{{char}}', '全局兼容 SillyTavern 占位宏变量'],
                  ] as Array<[keyof EngineSettings, string, string]>
                ).map(([k, title, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 6,
                      borderTop: '0.5px solid var(--divider)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 500 }}>{title}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{desc}</div>
                    </div>
                    <div
                      onClick={() =>
                        updateSettings((s) => ({
                          ...s,
                          engine: { ...s.engine, [k]: !s.engine[k] },
                        }))
                      }
                      className={`switch ${settings.engine[k] ? 'active' : ''}`}
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {/* User Personas */}
          {sub === 'persona' &&
            settings.personas.map((p) => (
              <div
                key={p.id}
                className="glass-card"
                style={{
                  padding: '14px 15px',
                  borderColor: p.active ? 'var(--accent)' : undefined,
                  background: p.active ? 'var(--card-strong)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <button
                    onClick={async () => {
                      await updateSettings((s) => ({
                        ...s,
                        personas: s.personas.map((x) => ({ ...x, active: x.id === p.id })),
                      }));
                      showToast(`已切换人设：${p.name}`);
                    }}
                    style={{ fontSize: 14, fontWeight: 600, textAlign: 'left' }}
                  >
                    {p.name}
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {p.active && (
                      <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                        ✓ 当前
                      </span>
                    )}
                    <button
                      onClick={() => {
                        setEditingPersona(p);
                        setPName(p.name);
                        setPBio(p.bio);
                      }}
                      style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}
                    >
                      编辑
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                  {p.bio || '未填写简介'}
                </div>
              </div>
            ))}

          {/* Themes & Reading Themes */}
          {sub === 'theme' && (
            <>
              {(['light', 'dark'] as const).map((grp) => (
                <React.Fragment key={grp}>
                  <div className="set-group-title" style={{ paddingBottom: 0 }}>
                    {grp === 'light' ? '浅色雾光' : '深色暗场'}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 9 }}>
                    {THEMES.filter((t) => t.group === grp).map((t) => {
                      const on = settings.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={async () => {
                            await setTheme(t.id);
                            showToast(`主题：${t.shortName}`);
                          }}
                          className="glass-card tactile"
                          style={{
                            padding: '12px 14px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            textAlign: 'left',
                            borderColor: on ? 'var(--accent)' : undefined,
                            background: on ? 'var(--card-strong)' : undefined,
                          }}
                        >
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 11,
                              background: t.swatch,
                              border: '0.5px solid rgba(255,255,255,0.45)',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                              {t.desc}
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
                </React.Fragment>
              ))}

              <div className="set-group-title" style={{ paddingTop: 6, paddingBottom: 0 }}>
                默认阅读页主题
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {READING_THEMES.map((rt) => {
                  const on = settings.defaultReadingTheme === rt.id;
                  return (
                    <button
                      key={rt.id}
                      onClick={async () => {
                        await updateSettings((s) => ({
                          ...s,
                          defaultReadingTheme: rt.id as ReadingThemeId,
                        }));
                        showToast(`默认阅读主题：${rt.name}`);
                      }}
                      className="tactile"
                      style={{
                        padding: 12,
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
                          marginBottom: 4,
                        }}
                      >
                        <span className="serif" style={{ fontSize: 13.5, fontWeight: 600 }}>
                          {rt.name}
                        </span>
                        {on && (
                          <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                            ✓
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 10.5, opacity: 0.75, lineHeight: 1.45 }}>
                        {rt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Data & Backup */}
          {sub === 'data' && (
            <>
              <div className="set-group-title" style={{ paddingBottom: 0 }}>
                按小说单独导出
              </div>
              <div className="glass-card" style={{ overflow: 'hidden' }}>
                {books.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12, color: 'var(--ink-muted)', textAlign: 'center' }}>
                    书架暂无小说可导出
                  </div>
                ) : (
                  books.map((b) => {
                    const stat = bookStats[b.id] ?? { words: 0, branches: 1, excerpt: '' };
                    return (
                      <button
                        key={b.id}
                        onClick={() => setExportTargetBookId(b.id)}
                        className="set-row"
                      >
                        <span className="set-icon">
                          <IconBook />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
                            《{b.title}》
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {formatWordCount(stat.words)} · {stat.branches} 条分支
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 500 }}>
                          导出
                        </span>
                        <IconChevron />
                      </button>
                    );
                  })
                )}
              </div>

              <div className="set-group-title" style={{ paddingTop: 6, paddingBottom: 0 }}>
                全量本地备份与迁移
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', padding: '0 6px', lineHeight: 1.55 }}>
                备份仅包含书目、分支、资产、记忆与外观设置，不会导出任何 API 连接与密钥；恢复备份时也会保留本机已配置的 API。
              </div>

              <button
                onClick={() => exportFullBackup(false)}
                className="btn-glass tactile"
                style={{ height: 42, fontSize: 13 }}
              >
                导出轻量本地备份 (.json)
              </button>
              <button
                onClick={() => exportFullBackup(true)}
                className="btn-primary tactile"
                style={{ height: 44, fontSize: 13 }}
              >
                导出全量备份含头像与插画 (.echo.zip)
              </button>

              <label
                className="btn-glass tactile"
                style={{ height: 42, fontSize: 12.5, cursor: 'pointer' }}
              >
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,.zip"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      await restoreBackupFile(file);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : '恢复失败，请检查文件格式');
                    } finally {
                      if (restoreInputRef.current) restoreInputRef.current.value = '';
                    }
                  }}
                />
                从本地 JSON / ZIP 备份恢复
              </label>

              <button
                onClick={() =>
                  openConfirm({
                    title: '清空所有本地数据',
                    message: '将清空全部书目、角色资产、记忆、酒馆记录与 API 配置并重置为空书架，此操作不可撤销。',
                    okLabel: '确认清空',
                    danger: true,
                    onConfirm: clearAllLocalData,
                  })
                }
                className="btn-glass tactile"
                style={{ height: 40, fontSize: 12.5, color: 'var(--danger)', marginTop: 6 }}
              >
                重置并清空全部本地数据
              </button>
            </>
          )}
        </div>
      </div>

      {/* Level 3: Tavo-style Add / Edit API Form */}
      <div className={`tier-l3 ${apiForm ? 'open' : ''}`}>
        <div className="sub-header">
          <button
            onClick={() => setApiForm(null)}
            className="back-pill tactile"
            style={{ height: 30, padding: '0 10px' }}
          >
            ‹ 返回
          </button>
          <span style={{ fontSize: 14.5, fontWeight: 600 }}>
            {apiForm ? `${apiForm.id ? '编辑' : '新建'}${apiForm.kind === 'image' ? '生图' : '聊天'} API` : ''}
          </span>
          <span style={{ width: 62 }} />
        </div>

        {apiForm && selectedProvMeta && (
          <div
            className="no-scroll"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '16px 18px calc(64px + var(--safe-bottom))',
              display: 'flex',
              flexDirection: 'column',
              gap: 13,
            }}
          >
            <div>
              <div className="set-group-title">名称</div>
              <input
                className="field"
                placeholder="例如：Claude 主力 / 中转站"
                value={apiForm.name}
                onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
              />
            </div>

            <div>
              <div className="set-group-title">服务提供方</div>
              <button
                onClick={() => setProviderSheetOpen(true)}
                className="field tactile"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: selectedProvMeta.color,
                    }}
                  />
                  <span style={{ fontWeight: 500 }}>{selectedProvMeta.name}</span>
                </span>
                <IconChevron />
              </button>
            </div>

            {!selectedProvMeta.needUrl && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 4px',
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  自定义接口地址 / 中转站代理
                </span>
                <div
                  onClick={() => setApiForm({ ...apiForm, overrideUrl: !apiForm.overrideUrl })}
                  className={`switch ${apiForm.overrideUrl ? 'active' : ''}`}
                />
              </div>
            )}

            {(selectedProvMeta.needUrl || apiForm.overrideUrl) && (
              <>
                <div>
                  <div className="set-group-title">协议</div>
                  <GlassSelect
                    value={apiForm.protocol}
                    options={protocolOptions}
                    onChange={(nextProto) => setApiForm({ ...apiForm, protocol: nextProto })}
                  />
                </div>
                <div>
                  <div className="set-group-title">接口地址 (Base URL)</div>
                  <input
                    className="field"
                    placeholder="https://api.example.com/v1"
                    value={apiForm.url}
                    onChange={(e) => setApiForm({ ...apiForm, url: e.target.value })}
                  />
                </div>
              </>
            )}

            <div>
              <div className="set-group-title">API 密钥</div>
              <input
                className="field"
                type="password"
                placeholder="sk-... / AIza..."
                value={apiForm.key}
                onChange={(e) => setApiForm({ ...apiForm, key: e.target.value })}
              />
            </div>

            <div>
              <div className="set-group-title">模型</div>
              <SearchableModelSelect
                value={apiForm.model}
                models={mergedModelOptions}
                loading={fetchingModels}
                liveCount={liveModels.length}
                statusHint={modelFetchHint}
                placeholder="点击选择或搜索模型 ID"
                onChange={(m) => setApiForm({ ...apiForm, model: m })}
                onOpen={() => autoFetchModels(apiForm, false)}
                onRefresh={() => autoFetchModels(apiForm, true)}
              />
            </div>

            <button
              onClick={handleSaveApiForm}
              className="btn-primary tactile"
              style={{ height: 46, fontSize: 14, marginTop: 8 }}
            >
              保存
            </button>
          </div>
        )}
      </div>

      {/* Provider Selector Sheet */}
      <BottomSheet
        open={providerSheetOpen}
        title="选择服务提供方"
        onClose={() => setProviderSheetOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {currentProviders.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                if (!apiForm) return;
                setLiveModels([]);
                setModelFetchHint(null);
                lastFetchSigRef.current = '';
                setApiForm({
                  ...apiForm,
                  provider: p.id,
                  protocol: p.defaultProtocol,
                  url: p.defaultUrl,
                  overrideUrl: p.needUrl,
                  model: p.models[0] || '',
                });
                setProviderSheetOpen(false);
              }}
              className="set-row"
              style={{ borderRadius: 12, borderBottom: 'none' }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: p.color,
                  flexShrink: 0,
                }}
              />
              <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500 }}>{p.name}</span>
              {apiForm?.provider === p.id && (
                <span style={{ color: 'var(--accent)', fontWeight: 600 }}>✓</span>
              )}
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* Persona Editor Sheet */}
      <BottomSheet
        open={Boolean(editingPersona)}
        title="编辑用户人设"
        onClose={() => setEditingPersona(null)}
        rightAction={
          editingPersona && settings.personas.length > 1 ? (
            <button
              onClick={async () => {
                const target = editingPersona;
                setEditingPersona(null);
                await updateSettings((s) => {
                  const next = s.personas.filter((p) => p.id !== target.id);
                  if (!next.some((p) => p.active) && next[0]) next[0].active = true;
                  return { ...s, personas: next };
                });
                showToast('已删除人设');
              }}
              style={{ fontSize: 12, color: 'var(--danger)' }}
            >
              删除
            </button>
          ) : null
        }
      >
        <input
          className="field"
          placeholder="称呼（替换 {{user}}）"
          value={pName}
          onChange={(e) => setPName(e.target.value)}
        />
        <textarea
          className="field"
          rows={3}
          placeholder="人设背景与说话习惯（替换 {{persona}}）"
          value={pBio}
          onChange={(e) => setPBio(e.target.value)}
        />
        <button
          onClick={async () => {
            if (!editingPersona || !pName.trim()) return;
            await updateSettings((s) => {
              const exists = s.personas.some((p) => p.id === editingPersona.id);
              const nextItem: UserPersona = {
                ...editingPersona,
                name: pName.trim(),
                bio: pBio.trim(),
              };
              return {
                ...s,
                personas: exists
                  ? s.personas.map((p) => (p.id === nextItem.id ? nextItem : p))
                  : [...s.personas, nextItem],
              };
            });
            setEditingPersona(null);
            showToast('已保存用户人设');
          }}
          className="btn-primary tactile"
          style={{ height: 42, fontSize: 13 }}
        >
          保存人设
        </button>
      </BottomSheet>

      {/* Per-book Export Sheet inside Data & Backup */}
      <BottomSheet
        open={Boolean(exportTargetBook)}
        title={exportTargetBook ? `导出《${exportTargetBook.title}》` : '导出'}
        onClose={() => setExportTargetBookId(null)}
      >
        {exportTargetBook && (
          <>
            <button
              onClick={() => exportBook(exportTargetBook.id, 'txt', 'branches')}
              className="btn-glass tactile"
              style={{ height: 42, fontSize: 13 }}
            >
              导出纯文本 (.txt)
            </button>
            <button
              onClick={() => exportBook(exportTargetBook.id, 'md', 'branches')}
              className="btn-glass tactile"
              style={{ height: 42, fontSize: 13 }}
            >
              导出 Markdown (.md)
            </button>
            <button
              onClick={() => exportBook(exportTargetBook.id, 'json', 'full')}
              className="btn-glass tactile"
              style={{ height: 42, fontSize: 13 }}
            >
              导出回声与酒馆数据包 (.json)
            </button>
            <button
              onClick={() => exportBook(exportTargetBook.id, 'zip', 'full')}
              className="btn-primary tactile"
              style={{ height: 42, fontSize: 13 }}
            >
              导出完整图文归档 (.echo.zip)
            </button>
          </>
        )}
      </BottomSheet>
    </section>
  );
};
