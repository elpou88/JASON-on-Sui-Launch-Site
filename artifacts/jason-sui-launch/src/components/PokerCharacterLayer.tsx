import './poker-character-layer.css';

const baseUrl = import.meta.env.BASE_URL || '/';

const characterAssets = {
  jason: `${baseUrl}poker-jason-reference.png`,
  lucia: `${baseUrl}poker-lucia-reference.png`,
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
  return (
    <div className={`poker-character-layer poker-character-layer-character-${character} poker-character-layer-action-${action}`} aria-label={`${character.toUpperCase()} poker character`}>
      <div className="poker-character-seat-glow" aria-hidden="true" />
      <img className="poker-character-image" src={characterAssets[character]} alt="" draggable="false" />
      <span className="poker-character-seat-label" aria-hidden="true">{character.toUpperCase()} / SIDE SEAT</span>
    </div>
  );
}