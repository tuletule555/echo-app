import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconCheck, IconChevronDown, IconClose, IconCycle, IconSearch } from './Icons';

export interface GlassSelectOption {
  value: string;
  label: string;
  desc?: string;
}

interface GlassSelectProps {
  value: string;
  options: GlassSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}

/**
 * Custom frosted liquid-glass dropdown menu replacing ugly native OS <select>.
 * Strictly adapts to all 6 light & dark themes.
 */
export const GlassSelect: React.FC<GlassSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = '请选择',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="glass-dropdown-wrap">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`field glass-dropdown-trigger tactile ${open ? 'open' : ''}`}
      >
        <span
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: 'left',
            fontWeight: 500,
            color: selected ? 'var(--ink)' : 'var(--ink-faint)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {selected ? selected.label : placeholder}
        </span>
        <IconChevronDown
          size={15}
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.22s var(--ease)',
          }}
        />
      </button>

      {open && (
        <div className="glass-dropdown-menu" role="listbox">
          <div className="glass-dropdown-list no-scroll">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`glass-dropdown-item ${isSelected ? 'active' : ''}`}
                >
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: isSelected ? 600 : 500,
                        color: isSelected ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      {opt.label}
                    </div>
                    {opt.desc && (
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {opt.desc}
                      </div>
                    )}
                  </div>
                  {isSelected && <IconCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

interface SearchableModelSelectProps {
  value: string;
  models: string[];
  loading?: boolean;
  liveCount?: number;
  statusHint?: string | null;
  placeholder?: string;
  onChange: (modelId: string) => void;
  onOpen?: () => void;
  onRefresh?: () => void;
}

/**
 * Frosted liquid-glass searchable dropdown for AI model selection.
 * Automatically populated via background fetch, supports live filtering & custom model IDs.
 */
export const SearchableModelSelect: React.FC<SearchableModelSelectProps> = ({
  value,
  models,
  loading = false,
  liveCount = 0,
  statusHint = null,
  placeholder = '点击选择或搜索模型 ID',
  onChange,
  onOpen,
  onRefresh,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    onOpen?.();
    const timer = window.setTimeout(() => {
      wrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      searchInputRef.current?.focus();
    }, 60);
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.toLowerCase().includes(q));
  }, [models, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(
    () => Boolean(trimmedQuery) && models.some((m) => m.toLowerCase() === trimmedQuery.toLowerCase()),
    [models, trimmedQuery]
  );

  return (
    <div ref={wrapRef} className="glass-dropdown-wrap">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`field glass-dropdown-trigger tactile ${open ? 'open' : ''}`}
      >
        <span
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: 'left',
            fontWeight: value ? 500 : 400,
            color: value ? 'var(--ink)' : 'var(--ink-faint)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {value || placeholder}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {loading && (
            <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 500 }}>同步中…</span>
          )}
          <IconChevronDown
            size={15}
            style={{
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.22s var(--ease)',
            }}
          />
        </span>
      </button>

      {open && (
        <div className="glass-dropdown-menu">
          {/* Inline Search Bar */}
          <div className="glass-dropdown-search">
            <IconSearch size={14} />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  e.preventDefault();
                  onChange(filtered[0] ?? trimmedQuery);
                  setQuery('');
                  setOpen(false);
                }
              }}
              placeholder="搜索模型名称，或输入自定义 ID…"
              style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: 'var(--ink)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{ color: 'var(--ink-muted)', display: 'inline-flex', padding: 2 }}
                aria-label="清空搜索"
              >
                <IconClose size={13} />
              </button>
            )}
          </div>

          {/* Quiet Status Meta Line */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '5px 12px 6px',
              fontSize: 10.5,
              color: 'var(--ink-muted)',
              borderBottom: '0.5px solid var(--divider)',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {loading
                ? '正在自动拉取可用模型…'
                : statusHint
                  ? statusHint
                  : liveCount > 0
                    ? `已自动同步 ${liveCount} 个模型${query ? ` · 匹配 ${filtered.length}` : ''}`
                    : `可选模型 (${filtered.length})`}
            </span>
            {onRefresh && (
              <button
                type="button"
                disabled={loading}
                onClick={(e) => {
                  e.stopPropagation();
                  onRefresh();
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  color: 'var(--accent)',
                  fontSize: 10.5,
                  fontWeight: 500,
                  opacity: loading ? 0.5 : 1,
                  flexShrink: 0,
                  marginLeft: 8,
                }}
                title="重新拉取模型列表"
              >
                <IconCycle size={11} />
                刷新
              </button>
            )}
          </div>

          {/* Filtered Model List */}
          <div className="glass-dropdown-list no-scroll" style={{ maxHeight: 224 }}>
            {trimmedQuery && !hasExactMatch && (
              <button
                type="button"
                onClick={() => {
                  onChange(trimmedQuery);
                  setQuery('');
                  setOpen(false);
                }}
                className="glass-dropdown-item"
                style={{ borderBottom: '0.5px solid var(--divider)' }}
              >
                <span style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 500 }}>
                  使用自定义模型：「{trimmedQuery}」
                </span>
              </button>
            )}

            {filtered.length === 0 && !trimmedQuery ? (
              <div
                style={{
                  padding: '16px 12px',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  textAlign: 'center',
                }}
              >
                {loading ? '正在获取模型列表…' : '暂无预设模型，请先填写接口地址与密钥，或在上方直接输入模型 ID'}
              </div>
            ) : filtered.length === 0 ? (
              <div
                style={{
                  padding: '12px',
                  fontSize: 11.5,
                  color: 'var(--ink-muted)',
                  textAlign: 'center',
                }}
              >
                列表中未匹配到「{trimmedQuery}」，可点上方直接使用
              </div>
            ) : (
              filtered.map((m) => {
                const isSelected = m === value;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onChange(m);
                      setQuery('');
                      setOpen(false);
                    }}
                    className={`glass-dropdown-item ${isSelected ? 'active' : ''}`}
                  >
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        textAlign: 'left',
                        fontSize: 12.5,
                        fontWeight: isSelected ? 600 : 400,
                        color: isSelected ? 'var(--accent)' : 'var(--ink)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {m}
                    </span>
                    {isSelected && <IconCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
