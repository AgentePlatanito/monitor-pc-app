import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CameraStreamStatus } from '../types/camera';
import {
  CAMERA_CONNECT_TIMEOUT_MS,
  CAMERA_RETRY_DELAY_MS,
  GO2RTC_STREAM_NAME,
} from '../constants/camera';
import { negotiateWebRtc } from '../services/go2rtcWebRtc';

interface CameraStreamState {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: CameraStreamStatus;
  hasAudio: boolean;
  resolutionLabel: string | null;
}

const PEER_DOWN_STATES: RTCPeerConnectionState[] = ['failed', 'disconnected', 'closed'];

// Plays the go2rtc stream over WebRTC while mounted. Retries every
// CAMERA_RETRY_DELAY_MS while offline; tears everything down on unmount.
export function useCameraStream(): CameraStreamState {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<CameraStreamStatus>('connecting');
  const [hasAudio, setHasAudio] = useState(false);
  const [resolutionLabel, setResolutionLabel] = useState<string | null>(null);

  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;
    // Explicitly typed so the narrowing holds inside the nested functions.
    const video: HTMLVideoElement = videoElement;

    let disposed = false;
    let pc: RTCPeerConnection | null = null;
    let abortController: AbortController | null = null;
    let connectTimeoutId: ReturnType<typeof setTimeout> | undefined;
    let retryTimeoutId: ReturnType<typeof setTimeout> | undefined;

    function closePeer() {
      abortController?.abort();
      abortController = null;
      clearTimeout(connectTimeoutId);
      if (pc) {
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
        pc = null;
      }
      video.srcObject = null;
    }

    function goOffline() {
      if (disposed) return;
      closePeer();
      setStatus('offline');
      setHasAudio(false);
      setResolutionLabel(null);
      clearTimeout(retryTimeoutId);
      retryTimeoutId = setTimeout(() => {
        setStatus('connecting');
        connect();
      }, CAMERA_RETRY_DELAY_MS);
    }

    function connect() {
      closePeer();

      const peer = new RTCPeerConnection();
      const controller = new AbortController();
      pc = peer;
      abortController = controller;

      peer.addTransceiver('video', { direction: 'recvonly' });
      peer.addTransceiver('audio', { direction: 'recvonly' });

      const stream = new MediaStream();
      peer.ontrack = (event) => {
        stream.addTrack(event.track);
      };
      peer.onconnectionstatechange = () => {
        if (pc === peer && PEER_DOWN_STATES.includes(peer.connectionState)) goOffline();
      };

      // Offline if the <video> has not started playing in time.
      connectTimeoutId = setTimeout(goOffline, CAMERA_CONNECT_TIMEOUT_MS);

      negotiateWebRtc(peer, GO2RTC_STREAM_NAME, controller.signal)
        .then(() => {
          if (pc !== peer) return;
          setHasAudio(stream.getAudioTracks().length > 0);
          video.srcObject = stream;
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || pc !== peer) return;
          console.error('Camera WebRTC negotiation failed:', error);
          goOffline();
        });
    }

    function handlePlaying() {
      if (!pc) return;
      clearTimeout(connectTimeoutId);
      setStatus('live');
    }

    function handleResolution() {
      setResolutionLabel(video.videoHeight > 0 ? `${video.videoHeight}p` : null);
    }

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('loadedmetadata', handleResolution);
    video.addEventListener('resize', handleResolution);

    connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimeoutId);
      closePeer();
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('loadedmetadata', handleResolution);
      video.removeEventListener('resize', handleResolution);
    };
  }, []);

  return { videoRef, status, hasAudio, resolutionLabel };
}
