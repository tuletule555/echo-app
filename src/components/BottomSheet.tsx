import React from 'react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  title,
  onClose,
  rightAction,
  children,
}) => {
  return (
    <>
      <div
        className={`sheet-backdrop ${open ? 'open' : ''}`}
        onClick={onClose}
      />
      <div className={`sheet ${open ? 'open' : ''}`} role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        <div
          style={{
            padding: '4px 20px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '0.5px solid var(--divider)',
            flexShrink: 0,
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 15,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {title}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
            {rightAction}
            <button
              onClick={onClose}
              style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}
            >
              关闭
            </button>
          </div>
        </div>
        <div
          className="no-scroll"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 20px 30px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {open ? children : null}
        </div>
      </div>
    </>
  );
};
