// Shared SVG defs for every Gauge. Rendered once in App so gradient and
// filter IDs stay unique in the DOM.
function GaugeDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="cpuGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00ff87" />
          <stop offset="100%" stopColor="#a8ff78" />
        </linearGradient>
        <linearGradient id="gpuGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00e5ff" />
          <stop offset="100%" stopColor="#1200ff" />
        </linearGradient>
        <linearGradient id="ramGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#d03dff" />
          <stop offset="100%" stopColor="#ff2a55" />
        </linearGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>
    </svg>
  );
}

export default GaugeDefs;
