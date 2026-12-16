import React, { useEffect, useState } from 'react';
import { repo } from '@/db/repositories';
import type { Asset } from '@/types/models';

const blobUrlCache = new Map<string, string>();

export function useMediaBlobUrl(blobId?: string): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    blobId ? blobUrlCache.get(blobId) ?? null : null
  );

  useEffect(() => {
    if (!blobId) {
      setUrl(null);
      return;
    }
    const cached = blobUrlCache.get(blobId);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    repo.getMediaBlob(blobId).then((rec) => {
      if (cancelled || !rec) return;
      const objUrl = URL.createObjectURL(rec.blob);
      blobUrlCache.set(blobId, objUrl);
      setUrl(objUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [blobId]);

  return url;
}

const PALETTES: Array<[string, string, string]> = [
  ['#DCE8E4', '#9EB8B0', '#2A3B37'],
  ['#F1E8DF', '#D4BEA8', '#6F5B4E'],
  ['#DDE6F2', '#A1B6D0', '#394B63'],
  ['#E8ECEA', '#B8C4C0', '#46524F'],
  ['#EDE4F0', '#C3B2CC', '#4E3F59'],
];

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h;
}

export const PortraitVisual: React.FC<{
  asset?: Asset | null;
  fallbackName?: string;
}> = ({ asset, fallbackName }) => {
  const blobUrl = useMediaBlobUrl(asset?.avatarBlobId);

  if (blobUrl) {
    return (
      <img
        src={blobUrl}
        alt={asset?.name || fallbackName || '角色头像'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          borderRadius: 'inherit',
        }}
      />
    );
  }

  const preset = asset?.avatarPresetId;
  const seed = preset === 'c-lu' ? 1 : preset === 'c-lin' ? 2 : preset === 'c-chen' ? 3 : hashName(asset?.name || fallbackName || 'E') % PALETTES.length;
  const [c1, c2, coat] = PALETTES[seed];
  const gradId = `echo-av-${seed}-${asset?.id?.slice(-4) || 'x'}`;

  return (
    <svg
      viewBox="0 0 120 140"
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 'inherit' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      <rect width="120" height="140" fill={`url(#${gradId})`} />
      <circle cx="60" cy="48" r="21" fill="#F5EAE0" />
      <path d="M38 46 C38 25, 82 25, 82 46 C77 36, 43 36, 38 46 Z" fill="#232C2A" />
      <path d="M24 140 C28 96, 42 84, 60 84 C78 84, 92 96, 96 140 Z" fill={coat} />
      <path d="M51 84 L60 104 L69 84" fill="#EFF3F1" />
      <circle cx="53" cy="49" r="1.7" fill="#232C2A" />
      <circle cx="67" cy="49" r="1.7" fill="#232C2A" />
      <path
        d="M56 58 Q60 60 64 58"
        stroke="#8C6D62"
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const AvatarCircle: React.FC<{
  asset?: Asset | null;
  fallbackName?: string;
  size: number;
  overlap?: boolean;
}> = ({ asset, fallbackName, size, overlap }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      overflow: 'hidden',
      border: '1.5px solid rgba(255,255,255,0.88)',
      boxShadow: '0 2px 6px rgba(0,0,0,0.14)',
      flexShrink: 0,
      marginLeft: overlap ? -8 : 0,
    }}
  >
    <PortraitVisual asset={asset} fallbackName={fallbackName} />
  </div>
);

export const IllustrationCard: React.FC<{
  blobId?: string;
  remoteUrl?: string;
  title: string;
  modelName?: string;
  onPreview?: (url: string) => void;
}> = ({ blobId, remoteUrl, title, modelName, onPreview }) => {
  const blobUrl = useMediaBlobUrl(blobId);
  const [imgFailed, setImgFailed] = useState(false);

  const src = blobUrl || remoteUrl || null;

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        if (src && !imgFailed && onPreview) onPreview(src);
      }}
      style={{
        marginTop: 10,
        borderRadius: 16,
        overflow: 'hidden',
        border: '0.5px solid var(--border-subtle)',
        background: 'var(--card-bg)',
        cursor: src && !imgFailed ? 'zoom-in' : 'default',
      }}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={`氛围插画 · ${title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }}
        />
      ) : imgFailed && remoteUrl ? (
        <div
          style={{
            padding: '16px 14px',
            textAlign: 'center',
            fontFamily: 'var(--font-sans)',
            fontSize: 12,
            color: 'var(--ink-muted)',
          }}
        >
          <div>图片链接暂无法内嵌加载</div>
          <a
            href={remoteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{ color: 'var(--accent)', fontWeight: 500, display: 'inline-block', marginTop: 6 }}
          >
            在新窗口打开原图 ↗
          </a>
        </div>
      ) : (
        <div className="shimmer-box" style={{ height: 132 }} />
      )}
      <div
        style={{
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontFamily: 'var(--font-sans)',
          fontSize: 10.5,
          color: 'var(--ink-muted)',
        }}
      >
        <span>氛围插画 · {title}</span>
        <span>{modelName || (blobId ? '本地插画' : '远端插画')}</span>
      </div>
    </div>
  );
};
