import {
  ArrowLeft,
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
import { useState } from 'react';
import { useCameraStream } from '../hooks/useCameraStream';
import type { CameraStreamStatus } from '../types/camera';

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

// Live go2rtc feed over WebRTC (useCameraStream). The PTZ buttons are still
// visual only: CSS hover/active feedback, no handlers.
function CameraCard({ onBack }: CameraCardProps) {
  const { videoRef, status, hasAudio, resolutionLabel } = useCameraStream();
  // Always starts muted (autoplay without a user gesture); not persisted.
  const [isMuted, setIsMuted] = useState(true);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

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
        </div>

        <div className="ptz-sidebar">
          <div className="ptz-group">
            <div className="ptz-title">Direction</div>
            <div className="d-pad">
              <button type="button" className="glass-btn btn-ptz up">
                <CaretUp />
              </button>
              <button type="button" className="glass-btn btn-ptz left">
                <CaretLeft />
              </button>
              <button type="button" className="glass-btn btn-ptz center" title="Auto Center">
                <ArrowsIn />
              </button>
              <button type="button" className="glass-btn btn-ptz right">
                <CaretRight />
              </button>
              <button type="button" className="glass-btn btn-ptz down">
                <CaretDown />
              </button>
            </div>
          </div>

          <div className="ptz-group">
            <div className="ptz-title">Zoom / Lens</div>
            <div className="zoom-controls">
              <button type="button" className="glass-btn btn-ptz" title="Zoom Out">
                <MagnifyingGlassMinus />
              </button>
              <button type="button" className="glass-btn btn-ptz" title="Zoom In">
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
