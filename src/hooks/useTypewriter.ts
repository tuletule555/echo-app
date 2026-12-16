import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Smooth character-by-character typewriter for live SSE streaming text
 * (Novel mode & Unified Tavern mode).
 * Reveals incoming tokens organically instead of jumping in network chunks.
 */
export function useStreamingTypewriter(targetText: string, active: boolean): string {
  const [displayedLen, setDisplayedLen] = useState(0);
  const targetRef = useRef(targetText);
  targetRef.current = targetText;

  // Reset whenever streaming stops or text resets/shrinks
  useEffect(() => {
    if (!active || !targetText) {
      setDisplayedLen(0);
      return;
    }
    setDisplayedLen((prev) => (prev > targetText.length ? targetText.length : prev));
  }, [active, targetText]);

  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const targetLen = targetRef.current.length;
      setDisplayedLen((prev) => {
        if (prev >= targetLen) return prev;
        const backlog = targetLen - prev;
        // Adaptive cadence: 1 char every ~24ms normally; gently speeds up if stream is way ahead
        const interval = backlog > 120 ? 10 : backlog > 48 ? 15 : 24;
        if (now - lastTick < interval) return prev;
        lastTick = now;
        const charsPerStep = backlog > 180 ? 3 : backlog > 70 ? 2 : 1;
        return Math.min(targetLen, prev + charsPerStep);
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return '';
  return targetText.slice(0, displayedLen);
}

/**
 * Classic Visual Novel / Galgame character-by-character typewriter for Theater mode.
 * Adds subtle punctuation rhythm and exposes tap-to-complete (`finishNow`).
 */
export function useVNTypewriter(
  fullText: string,
  beatKey: string | number,
  charIntervalMs = 28
): {
  displayedText: string;
  isTyping: boolean;
  finishNow: () => void;
} {
  const [index, setIndex] = useState(0);
  const textRef = useRef(fullText);
  textRef.current = fullText;

  useEffect(() => {
    setIndex(0);
  }, [beatKey, fullText]);

  useEffect(() => {
    if (!fullText || index >= fullText.length) return;
    const ch = fullText[index];
    let delay = charIntervalMs;
    if ('。！？…'.includes(ch)) delay = charIntervalMs * 3.1;
    else if ('，、；：—'.includes(ch)) delay = charIntervalMs * 1.65;

    const timer = window.setTimeout(() => {
      setIndex((prev) => Math.min(textRef.current.length, prev + 1));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [fullText, index, charIntervalMs]);

  const finishNow = useCallback(() => {
    setIndex(textRef.current.length);
  }, []);

  const isTyping = fullText.length > 0 && index < fullText.length;

  return {
    displayedText: fullText.slice(0, index),
    isTyping,
    finishNow,
  };
}
