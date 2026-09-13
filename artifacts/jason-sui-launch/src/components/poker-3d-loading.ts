import { useEffect, useState } from 'react';

export function browserSupportsWebGL() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function useWebGLAvailable() {
  const [available, setAvailable] = useState(browserSupportsWebGL);
  useEffect(() => setAvailable(browserSupportsWebGL()), []);
  return available;
}

export function useDeferred3D() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setReady(true));

    return () => window.cancelAnimationFrame(frame);
  }, []);
  return ready;
}