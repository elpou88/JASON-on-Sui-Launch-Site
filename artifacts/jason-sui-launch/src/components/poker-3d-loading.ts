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
    let timer: number | undefined;
    let idleHandle: number | undefined;
    const start3D = () => setReady(true);
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof idleWindow.requestIdleCallback === 'function') {
      idleHandle = idleWindow.requestIdleCallback(start3D, { timeout: 1600 });
    } else {
      timer = window.setTimeout(start3D, 1600);
    }

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      if (idleHandle !== undefined) idleWindow.cancelIdleCallback?.(idleHandle);
    };
  }, []);
  return ready;
}