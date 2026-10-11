import { GO2RTC_WEBRTC_PATH } from '../constants/camera';

function abortError(): DOMException {
  return new DOMException('WebRTC negotiation aborted', 'AbortError');
}

// No trickle ICE: the full offer (with all candidates) is sent in one request.
function waitForIceGatheringComplete(pc: RTCPeerConnection, signal: AbortSignal): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      signal.removeEventListener('abort', onAbort);
    };
    const onStateChange = () => {
      if (pc.iceGatheringState !== 'complete') return;
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };
    pc.addEventListener('icegatheringstatechange', onStateChange);
    signal.addEventListener('abort', onAbort);
  });
}

// Waits for the end of ICE gathering, POSTs the offer to GO2RTC_WEBRTC_PATH?src=<stream>
// and applies the answer. Throws if the response is not 2xx.
export async function negotiateWebRtc(
  pc: RTCPeerConnection,
  streamName: string,
  signal: AbortSignal,
): Promise<void> {
  await pc.setLocalDescription(await pc.createOffer());
  if (signal.aborted) throw abortError();
  await waitForIceGatheringComplete(pc, signal);

  const offerSdp = pc.localDescription?.sdp;
  if (!offerSdp) throw new Error('WebRTC offer has no SDP');

  const params = new URLSearchParams({ src: streamName });
  const response = await fetch(`${GO2RTC_WEBRTC_PATH}?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/sdp' },
    body: offerSdp,
    signal,
  });
  if (!response.ok) {
    throw new Error(`go2rtc WebRTC responded with status ${response.status}`);
  }

  const answerSdp = await response.text();
  if (signal.aborted) throw abortError();
  await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
}
