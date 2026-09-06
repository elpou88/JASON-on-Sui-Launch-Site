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