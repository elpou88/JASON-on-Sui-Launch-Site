const networkDefaults = {
  mainnet: {
    publisherUrl: null,
    aggregatorUrl: "https://aggregator.walrus-mainnet.walrus.space",
  },
  testnet: {
    publisherUrl: "https://publisher.walrus-testnet.walrus.space",
    aggregatorUrl: "https://aggregator.walrus-testnet.walrus.space",
  },
};

const MAX_READ_BYTES = 10 * 1024 * 1024;

function normalizeNetwork(network) {
  if (network !== "mainnet" && network !== "testnet") {
    throw new TypeError("Walrus network must be mainnet or testnet.");
  }
  return network;
}

function normalizeEndpoint(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${name} is required.`);
  }
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new TypeError(`${name} must be a valid HTTPS URL.`);
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new TypeError(`${name} must be an HTTPS URL without credentials, query parameters, or a fragment.`);
  }
  return url.toString().replace(/\/+$/, "");
}

function normalizeBlobId(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(value)) {
    throw new TypeError("Walrus blob ID is invalid.");
  }
  return value;
}

export function getWalrusNetworkDefaults(network) {
  return { ...networkDefaults[normalizeNetwork(network)] };
}

export function parseWalrusStoreResponse(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Walrus returned an invalid upload response.");
  }

  if (payload.alreadyCertified && typeof payload.alreadyCertified === "object") {
    const { blobId, endEpoch } = payload.alreadyCertified;
    return {
      status: "alreadyCertified",
      blobId: normalizeBlobId(blobId),
      endEpoch: Number.isSafeInteger(Number(endEpoch)) ? Number(endEpoch) : null,
      objectId: null,
    };
  }

  const created = payload.newlyCreated?.blobObject;
  if (created && typeof created === "object") {
    const endEpoch = created.storage?.endEpoch;
    return {
      status: "newlyCreated",
      blobId: normalizeBlobId(created.blobId),
      endEpoch: Number.isSafeInteger(Number(endEpoch)) ? Number(endEpoch) : null,
      objectId: typeof created.id === "string" ? created.id : null,
    };
  }

  throw new TypeError("Walrus returned an unsupported upload response shape.");
}

export async function storeWalrusBlob({
  publisherUrl,
  bytes,
  epochs,
  permanent = false,
  bearerToken,
  fetchImpl = globalThis.fetch,
  signal = AbortSignal.timeout(120_000),
}) {
  const endpoint = normalizeEndpoint(publisherUrl, "Walrus publisher URL");
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new TypeError("Walrus upload content must be non-empty bytes.");
  }
  if (!Number.isSafeInteger(epochs) || epochs < 1 || epochs > 53) {
    throw new TypeError("Walrus storage epochs must be an integer from 1 to 53.");
  }
  if (bearerToken !== undefined && (typeof bearerToken !== "string" || !bearerToken.trim())) {
    throw new TypeError("Walrus publisher token must be a non-empty string.");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");

  const url = new URL(`${endpoint}/v1/blobs`);
  url.searchParams.set("epochs", String(epochs));
  if (permanent) url.searchParams.set("permanent", "true");

  const headers = { "Content-Type": "application/json" };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const response = await fetchImpl(url, { method: "PUT", headers, body: bytes, signal });
  if (!response.ok) {
    throw new Error(`Walrus upload failed with HTTP ${response.status}.`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Walrus upload response was not valid JSON.");
  }
  return parseWalrusStoreResponse(payload);
}

async function readResponseBytes(response) {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_READ_BYTES) {
    throw new Error("Walrus manifest exceeds the 10 MiB safety limit.");
  }
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_READ_BYTES) {
      throw new Error("Walrus manifest exceeds the 10 MiB safety limit.");
    }
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let byteLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    byteLength += value.byteLength;
    if (byteLength > MAX_READ_BYTES) {
      await reader.cancel();
      throw new Error("Walrus manifest exceeds the 10 MiB safety limit.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readWalrusJsonBlob({
  aggregatorUrl,
  blobId,
  fetchImpl = globalThis.fetch,
  signal = AbortSignal.timeout(60_000),
}) {
  const endpoint = normalizeEndpoint(aggregatorUrl, "Walrus aggregator URL");
  const safeBlobId = normalizeBlobId(blobId);
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");

  const response = await fetchImpl(`${endpoint}/v1/blobs/${encodeURIComponent(safeBlobId)}`, {
    method: "GET",
    signal,
  });
  if (!response.ok) {
    throw new Error(`Walrus manifest read failed with HTTP ${response.status}.`);
  }
  const bytes = await readResponseBytes(response);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("Walrus manifest blob is not valid JSON.");
  }
}