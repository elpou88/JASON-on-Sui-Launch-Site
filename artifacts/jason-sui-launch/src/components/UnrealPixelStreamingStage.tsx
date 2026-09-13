import { useEffect, useRef } from 'react';
import { PokerCharacterLayer } from './PokerCharacterLayer';
import './unreal-pixel-streaming-stage.css';

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';

const streamUrl = (import.meta.env.VITE_UNREAL_PIXEL_STREAM_URL || '').trim();
const freeRigPreviewEnabled = (import.meta.env.VITE_FREE_RIG_PREVIEW || 'true').trim().toLowerCase() !== 'false';

export function UnrealPixelStreamingStage({ action }: { action: CharacterAction }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!streamUrl || !frame.current?.contentWindow) return;
    frame.current.contentWindow.postMessage(
      { type: 'jason.casino.action', action },
      new URL(streamUrl).origin,
    );
  }, [action]);

  if (!streamUrl) {
    return (
      <div className={`unreal-pixel-stage unreal-pixel-stage-offline ${freeRigPreviewEnabled ? 'unreal-pixel-stage-free' : ''}`} role="status">
        {freeRigPreviewEnabled ? (
          <>
            <PokerCharacterLayer action={action} />
            <span className="unreal-pixel-stage-free-label">4 PLAYERS / FREE MESH2MOTION RIG</span>
          </>
        ) : (
          <>
            <div className="unreal-pixel-stage-grid" aria-hidden="true" />
            <div className="unreal-pixel-stage-card">
              <span className="unreal-pixel-stage-kicker">UNREAL / PIXEL STREAMING</span>
              <strong>METAHUMAN RENDERER PENDING</strong>
              <p>The table is ready. Add VITE_UNREAL_PIXEL_STREAM_URL when the Unreal scene is available.</p>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="unreal-pixel-stage" aria-label="Unreal Engine MetaHuman stream">
      <iframe
        ref={frame}
        src={streamUrl}
        title="JASON Unreal Engine casino"
        allow="autoplay; fullscreen; microphone; camera; gamepad"
        allowFullScreen
      />
      <span className="unreal-pixel-stage-live">
        <i />
        UNREAL ENGINE / METAHUMAN LIVE
      </span>
    </div>
  );
}

export default UnrealPixelStreamingStage;