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
} from '@phosphor-icons/react';

interface CameraCardProps {
  onBack: () => void;
}

// Static mockup: the feed is a placeholder and the PTZ buttons only have
// CSS hover/active feedback (no handlers).
function CameraCard({ onBack }: CameraCardProps) {
  return (
    <div className="card module-camera">
      <div className="camera-header">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft />
          System Dashboard
        </button>
        <div className="badge-live">
          <div className="recording-dot" />
          LIVE
        </div>
      </div>

      <div className="camera-layout">
        <div className="video-feed-container">
          <CameraSlash className="video-feed-icon" />
          <div className="cam-osd cam-osd-top-left">CAM-01 [ENTRANCE] / 1080p 30fps</div>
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
