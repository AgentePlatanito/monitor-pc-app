import { useEffect, useRef, useState } from 'react';

/** Duración de cada interpolación; menor que el refresco mínimo (0.5 s). */
const ANIMATION_MS = 350;

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Devuelve `targetValue` interpolado con `requestAnimationFrame`.
 * Al montar devuelve el valor directo (no cuenta desde 0). Cada cambio anima
 * desde el valor mostrado en ese momento, así que un valor nuevo a mitad de
 * animación no produce saltos. Con `prefers-reduced-motion: reduce` el valor
 * nuevo se aplica sin animar.
 */
export function useAnimatedNumber(targetValue: number): number {
  const [displayed, setDisplayed] = useState(targetValue);
  const displayedRef = useRef(targetValue);

  useEffect(() => {
    const from = displayedRef.current;
    if (from === targetValue) return;

    const animate = Number.isFinite(from) && Number.isFinite(targetValue) && !prefersReducedMotion();
    let frameId = 0;
    let start: number | null = null;

    const tick = (now: number) => {
      if (!animate) {
        displayedRef.current = targetValue;
        setDisplayed(targetValue);
        return;
      }
      if (start === null) start = now;
      const t = Math.min((now - start) / ANIMATION_MS, 1);
      const next = t >= 1 ? targetValue : from + (targetValue - from) * easeOutCubic(t);
      displayedRef.current = next;
      setDisplayed(next);
      if (t < 1) frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [targetValue]);

  return displayed;
}
