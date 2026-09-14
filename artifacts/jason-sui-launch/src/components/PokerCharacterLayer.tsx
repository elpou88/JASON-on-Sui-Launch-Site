import { Suspense } from 'react';
import './poker-character-layer.css';
import { PokerCharacterCanvas } from './Poker3DScene';
import type { CharacterFacing, CharacterId } from './Poker3DScene';
import { useDeferred3D, useWebGLAvailable } from './poker-3d-loading';

const baseUrl = import.meta.env.BASE_URL || '/';

const characterAssets = {
  jason: `${baseUrl}poker-assets/jason/jason.glb`,
  lucia: `${baseUrl}poker-assets/cyber/cyberleek.glb`,
  skirt: `${baseUrl}poker-assets/lucia/GirlintheSkirt.fbx`,
  nova: `${baseUrl}poker-actor-nova.png`,
} as const;

const characterReferenceAssets = {
  jason: `${baseUrl}poker-jason-transparent.png`,
  lucia: `${baseUrl}poker-lucia-transparent.png`,
} as const;

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';
type PokerCharacter = keyof typeof characterAssets;

function CharacterReferenceFallback({ character }: { character: 'jason' | 'lucia' }) {
  return (
    <div className="poker-character-reference-fallback" aria-hidden="true">
      <img src={characterReferenceAssets[character]} alt="" draggable="false" />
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
             <CharacterReferenceFallback character={character as 'jason' | 'lucia'} />
         ) : (
             <Suspense fallback={<CharacterReferenceFallback character={character as 'jason' | 'lucia'} />}>
              <PokerCharacterCanvas character={character as CharacterId} action={action} facing={facing} />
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