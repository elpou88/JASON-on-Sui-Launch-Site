import './poker-character-layer.css';
import type { CharacterFacing } from './Poker3DScene';

const baseUrl = import.meta.env.BASE_URL || '/';

const characterAssets = {
  jason: `${baseUrl}jason-style-hero.png`,
  nova: `${baseUrl}poker-actor-nova.png`,
} as const;

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';
type PokerCharacter = keyof typeof characterAssets;

export function PokerCharacterLayer({
  action,
  character,
  facing = 'center',
}: {
  action: CharacterAction;
  character: PokerCharacter;
  facing?: CharacterFacing;
}) {
  const isStaticActor = true;

  return (
    <div className={`poker-character-layer poker-character-layer-character-${character} poker-character-layer-action-${action}`} aria-label={`${character.toUpperCase()} poker character`}>
      <div className="poker-character-seat-glow" aria-hidden="true" />
      {isStaticActor && (
        <div className="poker-character-static-asset">
          <img src={characterAssets[character]} alt="" draggable="false" />
        </div>
      )}
      <span className="poker-character-seat-label" aria-hidden="true">{character.toUpperCase()} / SIDE SEAT</span>
    </div>
  );
}