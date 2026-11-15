import {
  ArrowsIn,
  CameraSlash,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useCameraPtz } from '../hooks/useCameraPtz';
import { useCameraStream } from '../hooks/useCameraStream';
import { useCameraZoom } from '../hooks/useCameraZoom';
import type { CameraStreamStatus, PtzDirection } from '../types/camera';

const CAMERA_NAME = import.meta.env.VITE_CAMERA_NAME;

const BADGE_LABELS: Record<CameraStreamStatus, string> = {
  connecting: 'CONNECTING',
  live: 'LIVE',
  offline: 'OFFLINE',
};

const OFFLINE_TEXT = 'Camera offline — retrying…';

const DIRECTION_ICONS: Record<PtzDirection, ReactNode> = {
  up: <CaretUp />,
  down: <CaretDown />,
  left: <CaretLeft />,
  right: <CaretRight />,
};

const KEY_DIRECTIONS: Partial<Record<string, PtzDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

// Digital zoom keys (spec 10). Numpad keys also report key '+' / '-';
// event.code covers them regardless of layout.
const ZOOM_IN_KEYS = new Set(['+', '=']);
const ZOOM_OUT_KEYS = new Set(['-']);

const TEXT_ENTRY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

// Live go2rtc feed over WebRTC (useCameraStream). The d-pad drives the camera
// over ONVIF through the Vite middleware (useCameraPtz): hold to move, release
// to stop. Auto Center goes to the camera's "default" preset (set from the
// EZVIZ app) and resets the digital zoom. Zoom is digital (CSS scale on the
// video, useCameraZoom) and never reaches the camera. Keyboard: arrows move,
// H centers, +/- zoom. Everything is enabled only while the stream is live.
function CameraCard() {
  const { videoRef, status, hasAudio, resolutionLabel } = useCameraStream();
  const { startMove, stopMove, goHome, error: ptzError, activeDirection } = useCameraPtz();
  const isLive = status === 'live';
  const { zoom, zoomIn, zoomOut, resetZoom, canZoomIn, canZoomOut } = useCameraZoom(isLive);
  const [isHomeKeyDown, setIsHomeKeyDown] = useState(false);
  const keyboardDirectionRef = useRef<PtzDirection | null>(null);
  // Always starts muted (autoplay without a user gesture); not persisted.
  const [isMuted, setIsMuted] = useState(true);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  // "Go to center" also shows the full frame again.
  const goToCenter = useCallback(() => {
    resetZoom();
    goHome();
  }, [resetZoom, goHome]);

  // Leaving live (stream dropped) cancels any movement in progress.
  useEffect(() => {
    if (!isLive) stopMove();
  }, [isLive, stopMove]);

  // Keyboard PTZ, only registered while live (no requests otherwise).
  useEffect(() => {
    if (!isLive) return;

    function isTypingTarget(target: EventTarget | null) {
      return target instanceof HTMLElement && TEXT_ENTRY_TAGS.has(target.tagName);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const direction = KEY_DIRECTIONS[event.key];
      if (direction) {
        event.preventDefault();
        if (event.repeat) return;
        keyboardDirectionRef.current = direction;
        startMove(direction);
      } else if (event.key === 'h' || event.key === 'H') {
        if (event.repeat) return;
        setIsHomeKeyDown(true);
        goToCenter();
      } else if (ZOOM_IN_KEYS.has(event.key) || event.code === 'NumpadAdd') {
        event.preventDefault();
        if (!event.repeat) zoomIn();
      } else if (ZOOM_OUT_KEYS.has(event.key) || event.code === 'NumpadSubtract') {
        event.preventDefault();
        if (!event.repeat) zoomOut();
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      const direction = KEY_DIRECTIONS[event.key];
      if (direction && direction === keyboardDirectionRef.current) {
        keyboardDirectionRef.current = null;
        stopMove();
      } else if (event.key === 'h' || event.key === 'H') {
        setIsHomeKeyDown(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      keyboardDirectionRef.current = null;
      setIsHomeKeyDown(false);
    };
  }, [isLive, startMove, stopMove, goToCenter, zoomIn, zoomOut]);

  const handleDirectionPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
    direction: PtzDirection,
  ) => {
    if (!isLive || event.button !== 0) return;
    // Keeps pointerup on this button even if the pointer slides off it.
    event.currentTarget.setPointerCapture(event.pointerId);
    startMove(direction);
  };

  const renderDirectionButton = (direction: PtzDirection) => (
    <button
      type="button"
      className={`glass-btn btn-ptz ${direction}${activeDirection === direction ? ' is-pressed' : ''}`}
      disabled={!isLive}
      aria-label={`Move ${direction}`}
      onPointerDown={(event) => handleDirectionPointerDown(event, direction)}
      onPointerUp={stopMove}
      onPointerCancel={stopMove}
      onLostPointerCapture={stopMove}
      onContextMenu={(event) => event.preventDefault()} // touch long-press menu
    >
      {DIRECTION_ICONS[direction]}
    </button>
  );

  const badgeClassName = status === 'live' ? 'badge-live' : `badge-live is-${status}`;
  const osdText = resolutionLabel ? `${CAMERA_NAME} / ${resolutionLabel}` : CAMERA_NAME;

  return (
    <div className="card module-camera">
      <div className="camera-header">
        <div className={badgeClassName}>
          <div className="recording-dot" />
          {BADGE_LABELS[status]}
        </div>
      </div>

      <div className="camera-layout">
        {/* Connecting: the feed area shimmers like the other loading skeletons */}
        <div
          className={`video-feed-container${status === 'connecting' ? ' is-connecting' : ''}`}
          aria-busy={status === 'connecting'}
        >
          {status === 'connecting' && (
            <span className="visually-hidden" role="status">
              Connecting to camera…
            </span>
          )}
          {/* Always rendered: useCameraStream attaches to it on mount. */}
          {/* Digital zoom: CSS scale around the center, clipped by the container. */}
          <video
            ref={videoRef}
            className="video-feed"
            style={{ transform: `scale(${zoom})` }}
            autoPlay
            muted
            playsInline
          />
          {status === 'offline' && (
            <div className="video-feed-placeholder">
              <CameraSlash className="video-feed-icon" />
              <div className="video-feed-status">{OFFLINE_TEXT}</div>
            </div>
          )}
          <div className="cam-osd cam-osd-top-left">{osdText}</div>
          {zoom > 1 && <div className="cam-osd cam-osd-top-right">{zoom}x</div>}
          {status === 'live' && hasAudio && (
            <button
              type="button"
              className="glass-btn cam-mute-btn"
              onClick={toggleMute}
              title={isMuted ? 'Unmute' : 'Mute'}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <SpeakerSlash /> : <SpeakerHigh />}
            </button>
          )}
          {ptzError !== null && (
            <div className="cam-osd cam-osd-bottom-right cam-osd-error">PTZ error: {ptzError}</div>
          )}
        </div>

        <div className="ptz-sidebar">
          <div className="ptz-group">
            <div className="ptz-title">Direction</div>
            <div className="d-pad">
              {renderDirectionButton('up')}
              {renderDirectionButton('left')}
              <button
                type="button"
                className={`glass-btn btn-ptz center${isHomeKeyDown ? ' is-pressed' : ''}`}
                title="Auto Center"
                aria-label="Auto Center"
                disabled={!isLive}
                onClick={goToCenter}
              >
                <ArrowsIn />
              </button>
              {renderDirectionButton('right')}
              {renderDirectionButton('down')}
            </div>
          </div>

          <div className="ptz-group">
            <div className="ptz-title">Zoom</div>
            <div className="zoom-controls">
              <button
                type="button"
                className="glass-btn btn-ptz"
                title="Zoom out"
                aria-label="Zoom out"
                disabled={!isLive || !canZoomOut}
                onClick={() => isLive && zoomOut()}
              >
                <MagnifyingGlassMinus />
              </button>
              <div className="zoom-level" aria-live="polite">
                {zoom}x
              </div>
              <button
                type="button"
                className="glass-btn btn-ptz"
                title="Zoom in"
                aria-label="Zoom in"
                disabled={!isLive || !canZoomIn}
                onClick={() => isLive && zoomIn()}
              >
                <MagnifyingGlassPlus />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CameraCard;
