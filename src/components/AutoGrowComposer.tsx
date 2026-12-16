import React, { useLayoutEffect, useRef } from 'react';
import {
  IconClose,
  IconCycle,
  IconSparkles,
  IconWand,
} from '@/components/Icons';

export interface AutoGrowComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  onAbort: () => void;
  streaming: boolean;
  placeholder: string;
  submitLabel?: string;
  choices: string[];
  showChoices?: boolean;
  choicesLoading: boolean;
  onSelectChoice: (choice: string) => void;
  onGenerateChoices: () => void;
  onClearChoices: () => void;
  draftLoading: boolean;
  onGenerateDraft: () => void;
  rightSlot?: React.ReactNode;
}

const MAX_TEXTAREA_HEIGHT = 168; // ~8 lines (21px * 8)

export const AutoGrowComposer: React.FC<AutoGrowComposerProps> = ({
  value,
  onChange,
  onSubmit,
  onAbort,
  streaming,
  placeholder,
  submitLabel = '续写',
  choices,
  showChoices = true,
  choicesLoading,
  onSelectChoice,
  onGenerateChoices,
  onClearChoices,
  draftLoading,
  onGenerateDraft,
  rightSlot,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT);
    el.style.height = `${Math.max(21, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden';
  }, [value]);

  const visibleChoices = showChoices && !streaming ? choices.slice(0, 3) : [];

  const handleDraftClick = async () => {
    await onGenerateDraft();
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  return (
    <div className="pinned-composer-dock" onClick={(e) => e.stopPropagation()}>
      {/* Pinned 3 Plot Choices — always anchored directly above the bottom input box */}
      {visibleChoices.length > 0 && (
        <div className="choices-panel pinned">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 2px',
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: 'var(--rd-muted, var(--ink-muted))',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <IconSparkles size={12} style={{ color: 'var(--accent)' }} />
              接下来的走向
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                disabled={choicesLoading}
                onClick={onGenerateChoices}
                style={{
                  fontSize: 11,
                  color: 'var(--accent)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  opacity: choicesLoading ? 0.5 : 1,
                }}
              >
                <IconCycle size={11} />
                {choicesLoading ? '生成中…' : '换一批'}
              </button>
              <button
                type="button"
                onClick={onClearChoices}
                style={{
                  fontSize: 11,
                  color: 'var(--rd-muted, var(--ink-muted))',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <IconClose size={11} />
                收起
              </button>
            </div>
          </div>
          {visibleChoices.map((opt, idx) => (
            <button
              key={`${idx}-${opt}`}
              type="button"
              onClick={() => onSelectChoice(opt)}
              className="choice-option-btn tactile"
            >
              <span className="choice-idx">0{idx + 1}</span>
              <span style={{ flex: 1 }}>{opt}</span>
            </button>
          ))}
        </div>
      )}

      {/* Compact Action Strip: Generate Choices + AI Continuation Instruction Draft */}
      {!streaming && (
        <div className="composer-tools-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {visibleChoices.length === 0 && (
              <button
                type="button"
                disabled={choicesLoading}
                onClick={onGenerateChoices}
                className="composer-chip-btn tactile"
                style={{ color: 'var(--accent)' }}
              >
                <IconSparkles size={12} />
                <span>{choicesLoading ? '生成选项中…' : '生成 3 个选项'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={draftLoading}
              onClick={handleDraftClick}
              className="composer-chip-btn tactile"
              title="AI 根据当前剧情自动生成续写指令并填入输入框"
            >
              <IconWand size={12} />
              <span>{draftLoading ? '构思指令中…' : '续写指令'}</span>
            </button>
          </div>
          {rightSlot}
        </div>
      )}

      {/* Auto-growing Rounded Input Box (1 line -> ~8 lines, then vertical scroll) */}
      <div className="composer-box">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!streaming) onSubmit();
            }
          }}
          placeholder={placeholder}
          disabled={streaming}
          className="composer-textarea"
        />
        <button
          type="button"
          onClick={streaming ? onAbort : onSubmit}
          className={`composer-send-btn tactile ${streaming ? 'stop' : ''}`}
        >
          {streaming ? '停止' : value.trim() ? '发送' : submitLabel}
        </button>
      </div>
    </div>
  );
};
