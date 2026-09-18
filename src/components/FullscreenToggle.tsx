import { useEffect, useState } from 'react';
import { CornersIn, CornersOut } from '@phosphor-icons/react';

// Safari (desktop + iPadOS) only exposes the Fullscreen API behind the
// `webkit` prefix. iPhone Safari has no document-level Fullscreen API at
// all (only `<video>` elements support webkitEnterFullscreen), so this
// resolves to `undefined` there and the toggle hides itself.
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

function FullscreenToggle() {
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

  if (!isFullscreenSupported()) {
    // No fullscreen API available at all (e.g. iPhone Safari). Nothing this
    // button could do would work, so don't show a control that appears broken.
    return null;
  }

  const toggleFullscreen = () => {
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
  };

  return (
    <button
      type="button"
      className="fullscreen-toggle"
      onClick={toggleFullscreen}
      aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
      title={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
    >
      {isFullscreen ? <CornersIn /> : <CornersOut />}
    </button>
  );
}

export default FullscreenToggle;
