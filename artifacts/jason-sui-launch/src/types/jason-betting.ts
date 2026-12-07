export type EspnFixture = {
  id: string;
  name: string;
  shortName: string;
  sport: string;
  sportLabel: string;
  league: string;
  leagueLabel: string;
  startTime: string;
  status: string;
  home: string;
  away: string;
  homeLogo?: string;
  awayLogo?: string;
  venue?: string;
};

export type SportsMarketType = 'match_winner' | 'total_goals_1_5';

export type HouseMarketLine = {
  lineIndex: number;
  eventId: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  sportName: string;
  marketType: SportsMarketType;
  selection: number;
  oddsBps: string;
  matchStartMs: number;
  expiresAtMs: number;
  active: boolean;
};

export type HouseBankSnapshot = {
  bankId: string;
  assetType: string;
  asset: 'SUI' | 'JASON';
  vaultBalance: string;
  lockedLiability: string;
  availableLiquidity: string;
  maxBet: string;
  maxLiability: string;
  paused: boolean;
};

export type HouseSportsBoard = {
  configured: boolean;
  bookId: string | null;
  bookPaused: boolean;
  lines: HouseMarketLine[];
  banks: {
    SUI: HouseBankSnapshot | null;
    JASON: HouseBankSnapshot | null;
  };
};

export type JasonSportMarket = {
  id: string;
  fixtureId: string;
  fixtureName: string;
  sportLabel: string;
  leagueLabel: string;
  selection: string;
  odds: number;
  stake: number;
  currency: 'SUI' | 'JASON';
  makerWallet: string;
  remaining: number;
  status: 'open' | 'partial' | 'filled' | 'expired';
  expiresAt: string;
};