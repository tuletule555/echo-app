import React from 'react';
import { useEchoStore } from '@/store/useEchoStore';

export const ConfirmDialog: React.FC = () => {
  const dialog = useEchoStore((s) => s.confirmDialog);
  const closeConfirm = useEchoStore((s) => s.closeConfirm);

  if (!dialog) return null;

  return (
    <div className="dialog-backdrop" onClick={closeConfirm}>
      <div
        className="dialog-card"
        role="dialog"
        aria-modal="true"
        aria-label={dialog.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>
          {dialog.title}
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: 'var(--ink-muted)',
            lineHeight: 1.6,
            marginBottom: 18,
          }}
        >
          {dialog.message}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={closeConfirm}
            className="btn-glass tactile"
            style={{ flex: 1, height: 38, fontSize: 12.5 }}
          >
            取消
          </button>
          <button
            onClick={() => {
              const fn = dialog.onConfirm;
              closeConfirm();
              fn();
            }}
            className="btn-primary tactile"
            style={{
              flex: 1,
              height: 38,
              fontSize: 12.5,
              background: dialog.danger ? 'var(--danger)' : undefined,
              color: dialog.danger ? '#FFFFFF' : undefined,
            }}
          >
            {dialog.okLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
