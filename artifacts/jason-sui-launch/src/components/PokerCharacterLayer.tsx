import { lazy, Suspense } from 'react';
import './poker-character-layer.css';
import type { CharacterFacing, CharacterId } from './Poker3DScene';
import { useDeferred3D, useWebGLAvailable } from './poker-3d-loading';

const baseUrl = import.meta.env.BASE_URL || '/';
const PokerCharacterCanvas3D = lazy(() => import('./Poker3DScene').then(({ PokerCharacterCanvas }) => ({ default: PokerCharacterCanvas })));

const characterAssets = {
  jason: `${baseUrl}poker-assets/jason/jason.glb`,
  lucia: `${baseUrl}poker-assets/cyber/cyberleek.glb`,
  skirt: `${baseUrl}poker-assets/lucia/GirlintheSkirt.fbx`,
  nova: `${baseUrl}poker-actor-nova.png`,
} as const;

const fallbackAssets = {
  jason: `${baseUrl}poker-jason-transparent.png`,
  lucia: `${baseUrl}poker-lucia-transparent.png`,
  skirt: `${baseUrl}poker-lucia-transparent.png`,
} as const;

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';
type PokerCharacter = keyof typeof characterAssets;

function CharacterReferenceFallback({ character, loading }: { character: CharacterId; loading: boolean }) {
  if (loading) {
    return <div className="poker-character-loading-blank" aria-hidden="true" />;
  }

  return (
    <div className={`poker-3d-static-fallback poker-3d-static-fallback-${character}`} aria-label={`${character} reference preview`}>
      <img
        src={fallbackAssets[character as keyof typeof fallbackAssets]}
        alt=""
        draggable="false"
      />
      <span>{loading ? 'LOCAL MODEL / 3D LOADING' : 'LOCAL MODEL / WEBGL OFF'}</span>
    </div>
  );
}

export function PokerCharacterLayer({
  action,
  character,
  facing = 'center',
}: {
  action: CharacterAction;
  character: PokerCharacter;
  facing?: CharacterFacing;
}) {
  const isStaticActor = character === 'nova';
  const isBrowserModel = character === 'jason' || character === 'lucia' || character === 'skirt';
  const webglAvailable = useWebGLAvailable();
  const deferred3DReady = useDeferred3D();

  return (
    <div className={`poker-character-layer poker-character-layer-character-${character} poker-character-layer-action-${action}`} aria-label={`${character.toUpperCase()} poker character`}>
      <div className="poker-character-seat-glow" aria-hidden="true" />
       {isBrowserModel && (
         !webglAvailable || !deferred3DReady ? (
           <CharacterReferenceFallback character={character as CharacterId} loading={webglAvailable && !deferred3DReady} />
         ) : (
           <Suspense fallback={<CharacterReferenceFallback character={character as CharacterId} loading={true} />}>
             <PokerCharacterCanvas3D character={character as CharacterId} action={action} facing={facing} />
           </Suspense>
         )
       )}
      {isStaticActor && (
        <div className="poker-character-static-asset">
          <img src={characterAssets[character]} alt="" draggable="false" />
        </div>
      )}
      <span className="poker-character-seat-label" aria-hidden="true">{character.toUpperCase()} / SIDE SEAT</span>
    </div>
  );
}