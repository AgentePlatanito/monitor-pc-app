import { useCallback, useState } from 'react';
import { CAMERA_ZOOM_MAX, CAMERA_ZOOM_MIN, CAMERA_ZOOM_STEP } from '../constants/camera';

interface CameraZoomControls {
  zoom: number; // CAMERA_ZOOM_MIN..CAMERA_ZOOM_MAX in CAMERA_ZOOM_STEP steps
  zoomIn(): void;
  zoomOut(): void;
  resetZoom(): void;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

// Digital zoom level for the camera viewer (spec 10). Purely client-side:
// never touches the camera. Back to 1x whenever `enabled` turns false
// (stream left LIVE) and on every mount; not persisted.
export function useCameraZoom(enabled: boolean): CameraZoomControls {
  const [zoom, setZoom] = useState(CAMERA_ZOOM_MIN);
  const [wasEnabled, setWasEnabled] = useState(enabled);

  // Reset during render instead of in an effect (no extra frame at the old zoom).
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled);
    if (!enabled) setZoom(CAMERA_ZOOM_MIN);
  }

  const zoomIn = useCallback(() => {
    setZoom((current) => Math.min(current + CAMERA_ZOOM_STEP, CAMERA_ZOOM_MAX));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((current) => Math.max(current - CAMERA_ZOOM_STEP, CAMERA_ZOOM_MIN));
  }, []);

  const resetZoom = useCallback(() => setZoom(CAMERA_ZOOM_MIN), []);

  return {
    zoom,
    zoomIn,
    zoomOut,
    resetZoom,
    canZoomIn: zoom < CAMERA_ZOOM_MAX,
    canZoomOut: zoom > CAMERA_ZOOM_MIN,
  };
}
