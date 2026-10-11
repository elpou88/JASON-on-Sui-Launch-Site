import collection from '@/data/jason-crew-collection.json';

export type CrewRarity = (typeof collection.rarities)[number]['name'];
export type CrewCharacter = (typeof collection.characters)[number];

export type CrewTokenTraits = {
  serial: number;
  name: string;
  character: CrewCharacter;
  rarity: CrewRarity;
  finish: string;
  power: number;
  speed: number;
  stamina: number;
};

export const JASON_CREW_COLLECTION = collection;
export const JASON_CREW_SUPPLY = collection.maxSupply;

function rarityForSerial(serial: number): CrewRarity {
  const slot = (serial * 73) % JASON_CREW_SUPPLY;
  if (slot === 0) return 'Mythic';
  if (slot <= 9) return 'Legendary';
  if (slot <= 39) return 'Epic';
  if (slot <= 139) return 'Rare';
  if (slot <= 389) return 'Uncommon';
  return 'Common';
}

export function deriveCrewTokenTraits(serial: number): CrewTokenTraits {
  if (!Number.isSafeInteger(serial) || serial < 1 || serial > JASON_CREW_SUPPLY) {
    throw new RangeError(`Crew serial must be an integer from 1 to ${JASON_CREW_SUPPLY}.`);
  }

  const { stats } = collection;
  const power = stats.minimum + ((serial * stats.powerMultiplier + stats.powerOffset) % (stats.maximum - stats.minimum + 1));
  const speedMin = Math.max(stats.minimum, stats.total - stats.maximum - power);
  const speedMax = Math.min(stats.maximum, stats.total - stats.minimum - power);
  const speed = speedMin + ((serial * stats.speedMultiplier + stats.speedOffset) % (speedMax - speedMin + 1));
  const stamina = stats.total - power - speed;
  const character = collection.characters[(serial - 1) % collection.characters.length];

  return {
    serial,
    name: `${collection.name} #${String(serial).padStart(4, '0')}`,
    character,
    rarity: rarityForSerial(serial),
    finish: collection.finishes[(serial * 31 + 7) % collection.finishes.length],
    power,
    speed,
    stamina,
  };
}

export function crewImageFileName(serial: number): string {
  if (!Number.isSafeInteger(serial) || serial < 1 || serial > JASON_CREW_SUPPLY) {
    throw new RangeError(`Crew serial must be an integer from 1 to ${JASON_CREW_SUPPLY}.`);
  }
  return `${String(serial).padStart(4, '0')}.jpg`;
}
