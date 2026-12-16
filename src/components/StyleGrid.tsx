import React from 'react';
import type { WritingStyle } from '@/types/models';

export const StyleGrid: React.FC<{
  styles: WritingStyle[];
  activeId: string;
  onSelect: (id: string) => void;
}> = ({ styles, activeId, onSelect }) => (
  <div className="style-grid">
    {styles.map((st) => {
      const on = st.id === activeId;
      return (
        <button
          key={st.id}
          type="button"
          onClick={() => onSelect(st.id)}
          className={`style-card tactile ${on ? 'active' : ''}`}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--ink)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {st.name}
            </span>
            {on && (
              <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600, flexShrink: 0 }}>
                ✓
              </span>
            )}
          </div>
          <div
            className="clamp-2"
            style={{ fontSize: 11, lineHeight: 1.48, color: 'var(--ink-muted)' }}
          >
            {st.desc}
          </div>
        </button>
      );
    })}
  </div>
);
