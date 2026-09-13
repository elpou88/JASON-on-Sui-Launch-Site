import './poker-character-layer.css';
import { CharacterId, PokerCharacterCanvas } from './Poker3DScene';

const baseUrl = import.meta.env.BASE_URL || '/';

const characterAssets = {
  jason: `${baseUrl}poker-assets/jason/jason.glb`,
  lucia: `${baseUrl}poker-assets/cyber/cyberleek.glb`,
  skirt: `${baseUrl}poker-assets/lucia/GirlintheSkirt.fbx`,
  nova: `${baseUrl}poker-actor-nova.png`,
  ace: `${baseUrl}poker-actor-ace.png`,
  cipher: `${baseUrl}poker-actor-cipher.png`,
} as const;

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';
type PokerCharacter = keyof typeof characterAssets;

export function PokerCharacterLayer({
  action,
  character,
}: {
  action: CharacterAction;
  character: PokerCharacter;
}) {
  const isStaticActor = character === 'nova' || character === 'ace' || character === 'cipher';
  const isBrowserModel = character === 'jason' || character === 'lucia' || character === 'skirt';

  return (
    <div className={`poker-character-layer poker-character-layer-character-${character} poker-character-layer-action-${action}`} aria-label={`${character.toUpperCase()} poker character`}>
      <div className="poker-character-seat-glow" aria-hidden="true" />
      {isBrowserModel && <PokerCharacterCanvas character={character as CharacterId} action={action} />}
      {isStaticActor && (
        <div className="poker-character-static-asset">
          <img src={characterAssets[character]} alt="" draggable="false" />
        </div>
      )}
      <span className="poker-character-seat-label" aria-hidden="true">{character.toUpperCase()} / SIDE SEAT</span>
    </div>
  );
}