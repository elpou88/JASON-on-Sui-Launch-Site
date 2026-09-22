import assert from 'node:assert/strict';
import { canonicalMoveType, listAllFungibleCoins, normalizeSuiAddress, readFungibleBalance } from '../../artifacts/jason-sui-launch/src/lib/sui-coin-discovery.ts';

const jasonType = '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP';
const normalizedOwner = `0x${'0'.repeat(61)}abc`;

function createClient({ aggregateBalance, ownedObjects = [], listedCoins = [], listedCoinsByCall }) {
  const calls = { balances: [], listCoins: [], ownedObjects: [] };
  return {
    calls,
    getBalance: async (options) => {
      calls.balances.push(options);
      assert.equal(options.owner, normalizedOwner);
      return { balance: { balance: aggregateBalance } };
    },
    listCoins: async (options) => {
      calls.listCoins.push(options);
      assert.equal(options.owner, normalizedOwner);
      assert.equal(options.coinType, canonicalMoveType(jasonType));
      const objects = listedCoinsByCall?.[calls.listCoins.length - 1] ?? listedCoins;
      return { objects, hasNextPage: false, cursor: null };
    },
    listOwnedObjects: async (options) => {
      calls.ownedObjects.push(options);
      assert.equal(options.owner, normalizedOwner);
      return { objects: ownedObjects, hasNextPage: false, cursor: null };
    },
  };
}

{
  const client = createClient({
    aggregateBalance: '1234567',
    ownedObjects: [{
      objectId: '0xjason-coin',
      type: `0x2::coin::Coin<${jasonType}>`,
      json: { balance: '1234567' },
    }],
  });
  const balance = await readFungibleBalance(client, '0xabc', jasonType);
  const coins = await listAllFungibleCoins(client, '0xabc', jasonType, 'JASON');
  assert.equal(balance, 1234567n);
  assert.deepEqual(coins, [{ objectId: '0xjason-coin', balance: '1234567' }]);
  assert.equal(normalizeSuiAddress('0xabc'), normalizedOwner);
}

{
  const client = createClient({ aggregateBalance: '42' });
  await assert.rejects(
    () => listAllFungibleCoins(client, '0xabc', jasonType, 'JASON'),
    /non-zero JASON balance, but the Sui state service has not exposed a spendable JASON coin yet/,
  );
}

{
  const client = createClient({
    aggregateBalance: '42',
    listedCoinsByCall: [[], [{ objectId: '0xdelayed-jason-coin', balance: '42' }]],
  });
  assert.deepEqual(
    await listAllFungibleCoins(client, '0xabc', jasonType, 'JASON'),
    [{ objectId: '0xdelayed-jason-coin', balance: '42' }],
  );
}

{
  const client = createClient({ aggregateBalance: '0' });
  assert.deepEqual(await listAllFungibleCoins(client, '0xabc', jasonType, 'JASON'), []);
}

console.log('Sui wallet token discovery regression tests passed.');