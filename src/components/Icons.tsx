import React from 'react';

interface IconProps {
  size?: number;
  style?: React.CSSProperties;
}

const base = (size = 18): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
});

export const IconApi: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
  </svg>
);

export const IconImage: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <path d="M21 15l-5-5L5 21" />
  </svg>
);

export const IconPersona: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <circle cx="12" cy="8" r="4" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </svg>
);

export const IconBasic: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <line x1="4" y1="7" x2="20" y2="7" />
    <circle cx="9" cy="7" r="2" />
    <line x1="4" y1="17" x2="20" y2="17" />
    <circle cx="15" cy="17" r="2" />
  </svg>
);

export const IconStyle: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
    <line x1="16" y1="8" x2="2" y2="22" />
  </svg>
);

export const IconTheme: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const IconBook: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
);

export const IconWorld: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a13 13 0 0 1 0 18" />
    <path d="M12 3a13 13 0 0 0 0 18" />
  </svg>
);

export const IconRule: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </svg>
);

export const IconMemory: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5A1.5 1.5 0 0 0 10 20h4a1.5 1.5 0 0 0 1.5-1.5V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7z" />
    <line x1="9" y1="22" x2="15" y2="22" />
  </svg>
);

export const IconExport: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

export const IconData: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <ellipse cx="12" cy="5" rx="8" ry="3" />
    <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
    <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
  </svg>
);

export const IconChevron: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg
    {...base(size)}
    strokeWidth={1.5}
    style={{ color: 'var(--ink-faint)', flexShrink: 0, ...style }}
  >
    <path d="M9 18l6-6-6-6" />
  </svg>
);

export const IconCycle: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

export const IconSettings: React.FC<IconProps> = ({ size = 16, style }) => (
  <svg {...base(size)} style={style}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ size = 19, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const IconLayers: React.FC<IconProps> = ({ size = 18, style }) => (
  <svg {...base(size)} style={style}>
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 17 12 22 22 17" />
    <polyline points="2 12 12 17 22 12" />
  </svg>
);

export const IconEchoMark: React.FC<IconProps> = ({ size = 28, style }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" style={style}>
    <path
      d="M10 34 C15 18, 19 13, 24 13 C29 13, 33 18, 38 34"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M16 34 C19 23, 21.5 20, 24 20 C26.5 20, 29 23, 32 34"
      stroke="var(--accent)"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="24" cy="33.5" r="2.2" fill="currentColor" />
  </svg>
);

export const IconRewrite: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <path d="M3 12a9 9 0 0 1 15.36-6.36L21 8" />
    <polyline points="21 3 21 8 16 8" />
    <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" />
    <polyline points="3 21 3 16 8 16" />
  </svg>
);

export const IconAdvance: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <polygon points="5 4 15 12 5 20 5 4" />
    <line x1="19" y1="5" x2="19" y2="19" />
  </svg>
);

export const IconRewind: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <polyline points="3 3 3 8 8 8" />
    <polyline points="12 7 12 12 15.5 14" />
  </svg>
);

export const IconSparkles: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <path d="M12 3l1.6 4.8L18.4 9.4l-4.8 1.6L12 15.8l-1.6-4.8-4.8-1.6 4.8-1.6L12 3z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg
    {...base(size)}
    strokeWidth={1.5}
    style={{ color: 'var(--ink-muted)', flexShrink: 0, ...style }}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg
    {...base(size)}
    strokeWidth={1.5}
    style={{ color: 'var(--ink-faint)', flexShrink: 0, ...style }}
  >
    <circle cx="11" cy="11" r="7" />
    <line x1="20" y1="20" x2="16.2" y2="16.2" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.8} style={style}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ size = 13, style }) => (
  <svg {...base(size)} strokeWidth={1.6} style={style}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const IconMore: React.FC<IconProps> = ({ size = 15, style }) => (
  <svg {...base(size)} strokeWidth={1.6} style={style}>
    <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

export const IconWand: React.FC<IconProps> = ({ size = 13, style }) => (
  <svg {...base(size)} strokeWidth={1.5} style={style}>
    <path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5" />
  </svg>
);

export const IconSend: React.FC<IconProps> = ({ size = 14, style }) => (
  <svg {...base(size)} strokeWidth={1.8} style={style}>
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);


