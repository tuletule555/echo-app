import React, { useRef, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useEchoStore } from '@/store/useEchoStore';

export const ImportSheet: React.FC = () => {
  const open = useEchoStore((s) => s.importSheetOpen);
  const setOpen = useEchoStore((s) => s.setImportSheetOpen);
  const importFromFile = useEchoStore((s) => s.importFromFile);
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

  return (
    <BottomSheet open={open} title="全资产智能导入" onClose={() => setOpen(false)}>
      <label
        className="glass-card tactile"
        style={{
          padding: '28px 16px',
          textAlign: 'center',
          borderStyle: 'dashed',
          borderColor: 'var(--accent)',
          cursor: busy ? 'wait' : 'pointer',
          display: 'block',
          opacity: busy ? 0.65 : 1,
          marginBottom: 8,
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
        <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 8 }}>
          {busy ? '正在解析本地文件…' : '选择本地文件解析'}
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.65 }}>
          PNG / JSON 角色卡（含内嵌世界书自动提取）
          <br />
          JSON 世界书 / 写作预设 / 正则规则
          <br />
          TXT / MD / EPUB 小说 · 回声本地备份 (.json / .zip)
        </div>
      </label>
    </BottomSheet>
  );
};
