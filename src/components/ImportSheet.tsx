import React, { useRef, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useEchoStore } from '@/store/useEchoStore';

export const ImportSheet: React.FC = () => {
  const open = useEchoStore((s) => s.importSheetOpen);
  const setOpen = useEchoStore((s) => s.setImportSheetOpen);
  const importFromFile = useEchoStore((s) => s.importFromFile);
  const importDemo = useEchoStore((s) => s.importDemo);
  const showToast = useEchoStore((s) => s.showToast);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await importFromFile(file);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解析失败，请检查文件格式');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDemo = async (
    kind: 'character' | 'worldbook' | 'preset' | 'rule' | 'novel'
  ) => {
    setBusy(true);
    try {
      await importDemo(kind);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} title="全资产智能导入" onClose={() => setOpen(false)}>
      <label
        className="glass-card tactile"
        style={{
          padding: '24px 14px',
          textAlign: 'center',
          borderStyle: 'dashed',
          borderColor: 'var(--accent)',
          cursor: busy ? 'wait' : 'pointer',
          display: 'block',
          opacity: busy ? 0.65 : 1,
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.epub,.png,.json,.zip"
          className="hidden"
          onChange={handleFileChange}
          disabled={busy}
        />
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
          {busy ? '正在解析本地文件…' : '选择本地文件解析'}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.6 }}>
          PNG 角色卡 (chara / ccv3) · JSON 世界书 / 预设 / 正则
          <br />
          TXT / MD / EPUB 小说 · 回声本地备份 (.json / .zip)
        </div>
      </label>

      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
        快速新建示例资产模板
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 6 }}>
        <button
          disabled={busy}
          onClick={() => handleDemo('character')}
          className="btn-glass tactile"
          style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
        >
          + 角色卡模板
        </button>
        <button
          disabled={busy}
          onClick={() => handleDemo('worldbook')}
          className="btn-glass tactile"
          style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
        >
          + 世界书模板
        </button>
        <button
          disabled={busy}
          onClick={() => handleDemo('preset')}
          className="btn-glass tactile"
          style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
        >
          + 写作预设
        </button>
        <button
          disabled={busy}
          onClick={() => handleDemo('rule')}
          className="btn-glass tactile"
          style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
        >
          + 正则规则
        </button>
      </div>
    </BottomSheet>
  );
};
