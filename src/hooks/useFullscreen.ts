import { useCallback, useEffect, useState } from 'react';

// Safari (desktop + iPadOS) only exposes the Fullscreen API behind the
// `webkit` prefix. iPhone Safari has no document-level Fullscreen API at
// all (only `<video>` elements support webkitEnterFullscreen), so
// `isSupported` is false there and callers should hide their control.
type PrefixedFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type PrefixedFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function getFullscreenElement() {
  const doc = document as PrefixedFullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function isFullscreenSupported() {
  const el = document.documentElement as PrefixedFullscreenElement;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

export function useFullscreen(): { isSupported: boolean; isFullscreen: boolean; toggle: () => void } {
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(getFullscreenElement()));

  useEffect(() => {
    const handleChange = () => setIsFullscreen(Boolean(getFullscreenElement()));
    document.addEventListener('fullscreenchange', handleChange);
    document.addEventListener('webkitfullscreenchange', handleChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleChange);
      document.removeEventListener('webkitfullscreenchange', handleChange);
    };
  }, []);

  const toggle = useCallback(() => {
    const doc = document as PrefixedFullscreenDocument;
    const el = document.documentElement as PrefixedFullscreenElement;

    if (getFullscreenElement()) {
      const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
      exit?.call(doc)?.catch?.(() => {});
    } else {
      const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
      request?.call(el)?.catch?.(() => {
        // Fullscreen can be denied (e.g. no user gesture); ignore.
      });
    }
  }, []);

  return { isSupported: isFullscreenSupported(), isFullscreen, toggle };
}
