import assert from 'node:assert/strict';

const curveId = '0x278af8e56c193dde4b088466de96326882de9d970e466f62da286d195116f2f9';
const curveApiUrl = `https://suipump-main-web.onrender.com/token/${curveId}`;
const tradeCount = 1000;
const suiPerTrade = 0.005;
const batchSize = 25;

function packBatch(startIndex, count, amount) {
  return Array.from({ length: count }, (_, index) => ({
    index: startIndex + index + 1,
    target: 'bonding_curve::buy',
    curve: curveId,
    amountMist: Math.round(amount * 1_000_000_000),
  }));
}

const response = await fetch(curveApiUrl);
assert.equal(response.ok, true, `JASON curve endpoint returned ${response.status}`);
const curve = await response.json();

assert.equal(curve.name, 'Jason');
assert.equal(curve.symbol, 'JASON');
assert.equal(curve.curve_id, curveId);
assert.equal(curve.graduated, false);
assert.ok(Number(curve.initial_shared_version) > 0);

const totalSui = tradeCount * suiPerTrade;
assert.equal(totalSui, 5);
assert.equal(Math.round(suiPerTrade * 1_000_000_000), 5_000_000);
assert.equal(tradeCount % batchSize, 0);

const batches = Array.from({ length: tradeCount / batchSize }, (_, batchIndex) =>
  packBatch(batchIndex * batchSize, batchSize, suiPerTrade),
);
assert.equal(batches.length, 40);
assert.equal(batches.flat().length, tradeCount);
assert.equal(batches.every((batch) => batch.length === batchSize), true);
assert.equal(batches.flat().every((command) => command.amountMist === 5_000_000), true);

const packedBytes = Buffer.byteLength(JSON.stringify(batches));
assert.ok(packedBytes > 0);

console.log('PASS: live JASON curve read-only check');
console.log(`PASS: ${tradeCount} buys at ${suiPerTrade} SUI = ${totalSui} SUI principal`);
console.log(`PASS: split into ${batches.length} batches of ${batchSize} buys (${batchSize * suiPerTrade} SUI each)`);
console.log(`PASS: packed local plan size = ${(packedBytes / 1024).toFixed(1)} KiB`);
console.log('SAFE TEST: no wallet, signature, or transaction broadcast was used');