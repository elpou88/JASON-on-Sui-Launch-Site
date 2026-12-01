import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [wageringGate, casinoConfig, casinoComponent, slotsConfig, slotsComponent] =
  await Promise.all([
    readFile(new URL("../artifacts/jason-sui-launch/src/lib/browser-wagering.ts", import.meta.url), "utf8"),
    readFile(new URL("../artifacts/jason-sui-launch/src/lib/casino-config.ts", import.meta.url), "utf8"),
    readFile(new URL("../artifacts/jason-sui-launch/src/components/JasonCasino.tsx", import.meta.url), "utf8"),
    readFile(new URL("../artifacts/jason-sui-launch/src/lib/jason-slots-config.ts", import.meta.url), "utf8"),
    readFile(new URL("../artifacts/jason-sui-launch/src/components/slots/JasonSlotsArcade.tsx", import.meta.url), "utf8"),
  ]);

assert.match(wageringGate, /BROWSER_WAGERING_ENABLED\s*=\s*false/);
assert.match(casinoComponent, /!BROWSER_WAGERING_ENABLED/);
assert.match(casinoComponent, /casinoConfig\.network === 'mainnet'/);
assert.match(slotsConfig, /wageringEnabled:\s*BROWSER_WAGERING_ENABLED/);
assert.match(slotsComponent, /if \(!slotsConfig\.wageringEnabled\)/);
assert.match(casinoConfig, /const claimablePlayEnabled = network === 'mainnet'\s*\?\s*false/);

console.log("Browser casino and slots wagering remain locked, including mainnet claimable play.");
