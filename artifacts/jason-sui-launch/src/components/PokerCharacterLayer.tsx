import './poker-character-layer.css';
import { PokerCharacterCanvas } from './Poker3DScene';

const baseUrl = import.meta.env.BASE_URL || '/';

const characterAssets = {
  jason: `${baseUrl}poker-assets/jason/jason.glb`,
  lucia: `${baseUrl}poker-assets/cyber/cyberleek.glb`,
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
      <PokerCharacterCanvas character={character} action={action} />
      <span className="poker-character-seat-label" aria-hidden="true">{character.toUpperCase()} / SIDE SEAT</span>
    </div>
  );
}