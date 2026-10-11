import {
  ArrowLeft,
  ArrowsIn,
  CameraSlash,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useCameraPtz } from '../hooks/useCameraPtz';
import { useCameraStream } from '../hooks/useCameraStream';
import type { CameraStreamStatus, PtzDirection } from '../types/camera';

interface CameraCardProps {
  onBack: () => void;
}

const CAMERA_NAME = import.meta.env.VITE_CAMERA_NAME;

const BADGE_LABELS: Record<CameraStreamStatus, string> = {
  connecting: 'CONNECTING',
  live: 'LIVE',
  offline: 'OFFLINE',
};

const PLACEHOLDER_TEXT: Record<Exclude<CameraStreamStatus, 'live'>, string> = {
  connecting: 'Connecting…',
  offline: 'Camera offline — retrying…',
};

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

const TEXT_ENTRY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

// Live go2rtc feed over WebRTC (useCameraStream). The d-pad drives the camera
// over ONVIF through the Vite middleware (useCameraPtz): hold to move, release
// to stop; the center button goes to the camera's Home position. Arrow keys
// and H do the same from the keyboard. Enabled only while the stream is live.
function CameraCard({ onBack }: CameraCardProps) {
  const { videoRef, status, hasAudio, resolutionLabel } = useCameraStream();
  const { startMove, stopMove, goHome, error: ptzError, activeDirection } = useCameraPtz();
  const isLive = status === 'live';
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
        goHome();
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
  }, [isLive, startMove, stopMove, goHome]);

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
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft />
          System Dashboard
        </button>
        <div className={badgeClassName}>
          <div className="recording-dot" />
          {BADGE_LABELS[status]}
        </div>
      </div>

      <div className="camera-layout">
        <div className="video-feed-container">
          {/* Always rendered: useCameraStream attaches to it on mount. */}
          <video ref={videoRef} className="video-feed" autoPlay muted playsInline />
          {status !== 'live' && (
            <div className="video-feed-placeholder">
              <CameraSlash className="video-feed-icon" />
              <div className="video-feed-status">{PLACEHOLDER_TEXT[status]}</div>
            </div>
          )}
          <div className="cam-osd cam-osd-top-left">{osdText}</div>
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
                onClick={goHome}
              >
                <ArrowsIn />
              </button>
              {renderDirectionButton('right')}
              {renderDirectionButton('down')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CameraCard;
