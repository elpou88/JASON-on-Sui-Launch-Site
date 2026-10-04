import assert from "node:assert/strict";
import test from "node:test";
import {
  getWalrusNetworkDefaults,
  parseWalrusStoreResponse,
  readWalrusJsonBlob,
  storeWalrusBlob,
} from "../../walrus-casino-client.mjs";

test("uses the public test publisher but never invents a mainnet publisher", () => {
  assert.equal(
    getWalrusNetworkDefaults("testnet").publisherUrl,
    "https://publisher.walrus-testnet.walrus.space",
  );
  assert.equal(getWalrusNetworkDefaults("mainnet").publisherUrl, null);
  assert.equal(
    getWalrusNetworkDefaults("mainnet").aggregatorUrl,
    "https://aggregator.walrus-mainnet.walrus.space",
  );
  assert.throws(() => getWalrusNetworkDefaults("devnet"), /mainnet or testnet/);
});

test("parses both documented Walrus upload response forms", () => {
  assert.deepEqual(parseWalrusStoreResponse({
    alreadyCertified: { blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk", endEpoch: 35 },
  }), {
    status: "alreadyCertified",
    blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
    endEpoch: 35,
    objectId: null,
  });

  assert.deepEqual(parseWalrusStoreResponse({
    newlyCreated: {
      blobObject: {
        id: "0x123",
        blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
        storage: { endEpoch: 36 },
      },
    },
  }), {
    status: "newlyCreated",
    blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
    endEpoch: 36,
    objectId: "0x123",
  });
  assert.throws(() => parseWalrusStoreResponse({}), /unsupported upload response/);
});

test("uploads exact batch bytes with explicit epochs and optional publisher auth", async () => {
  let request;
  const result = await storeWalrusBlob({
    publisherUrl: "https://walrus.example/",
    bytes: Buffer.from('{"schema":"test"}'),
    epochs: 4,
    permanent: true,
    bearerToken: "not-a-real-token",
    fetchImpl: async (url, init) => {
      request = { url: new URL(url), init };
      return new Response(JSON.stringify({
        newlyCreated: {
          blobObject: {
            id: "0x123",
            blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
            storage: { endEpoch: 39 },
          },
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  assert.equal(request.init.method, "PUT");
  assert.equal(request.url.href, "https://walrus.example/v1/blobs?epochs=4&permanent=true");
  assert.equal(request.init.headers.Authorization, "Bearer not-a-real-token");
  assert.equal(Buffer.from(request.init.body).toString(), '{"schema":"test"}');
  assert.equal(result.status, "newlyCreated");
});

test("rejects unsafe upload configuration and does not expose publisher error bodies", async () => {
  await assert.rejects(storeWalrusBlob({
    publisherUrl: "http://publisher.example",
    bytes: Buffer.from("data"),
    epochs: 1,
    fetchImpl: async () => new Response("{}"),
  }), /HTTPS URL/);

  await assert.rejects(storeWalrusBlob({
    publisherUrl: "https://publisher.example",
    bytes: Buffer.from("data"),
    epochs: 0,
    fetchImpl: async () => new Response("{}"),
  }), /epochs/);

  await assert.rejects(storeWalrusBlob({
    publisherUrl: "https://publisher.example",
    bytes: Buffer.from("data"),
    epochs: 1,
    fetchImpl: async () => new Response("private response details", { status: 503 }),
  }), (error) => {
    assert.match(error.message, /HTTP 503/);
    assert.doesNotMatch(error.message, /private response details/);
    return true;
  });
});

test("reads a previous manifest as bounded JSON through an aggregator", async () => {
  let requestedUrl;
  const manifest = { schema: "jason.casino.archive.manifest", revision: 2 };
  const result = await readWalrusJsonBlob({
    aggregatorUrl: "https://aggregator.example/",
    blobId: "M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
    fetchImpl: async (url) => {
      requestedUrl = String(url);
      return new Response(JSON.stringify(manifest), { status: 200 });
    },
  });
  assert.deepEqual(result, manifest);
  assert.equal(
    requestedUrl,
    "https://aggregator.example/v1/blobs/M4hsZGQ1oCktdzegB6HnI6Mi28S2nqOPHxK-W7_4BUk",
  );
  await assert.rejects(readWalrusJsonBlob({
    aggregatorUrl: "https://aggregator.example",
    blobId: "invalid",
    fetchImpl: async () => new Response("{}"),
  }), /blob ID is invalid/);
});