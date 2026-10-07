import type { Transaction } from '@mysten/sui/transactions';

export type SuiNetwork = 'mainnet' | 'testnet' | 'devnet' | 'localnet';
export type SuiTransaction = Transaction | Uint8Array;

export interface JasonOptions {
  network: SuiNetwork;
  graphqlUrl?: string;
  executor?: (transaction: SuiTransaction) => Promise<unknown>;
  fetcher?: typeof fetch;
  pollIntervalMs?: number;
  timeoutMs?: number;
}

export interface JasonTransaction<TReceipt = unknown> {
  digest: string;
  network: SuiNetwork;
  receipt: TReceipt;
}

export interface JasonConsistencyToken {
  digest: string;
  network: SuiNetwork;
  checkpoint: number;
  status: 'SUCCESS';
}

export interface JasonObject<TContent = unknown> {
  objectId: string;
  version: number;
  digest: string;
  checkpoint: number;
  type: string | null;
  content: TContent | null;
}

export interface StaleState {
  objectId: string;
  requestedVersion?: string;
  receivedVersion?: number;
  requestedCheckpoint?: number;
  receivedCheckpoint: number;
}

export interface ReadOptions {
  after?: JasonTransaction | JasonConsistencyToken | string;
  minVersion?: string | number | bigint;
  signal?: AbortSignal;
  onStale?: (state: StaleState) => void;
}

export interface ReadObjectOptions extends ReadOptions {
  id: string;
}

export interface ReadOptionsByObject extends ReadOptions {
  object: string;
}

export interface ConsistentOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

const GRAPHQL_ENDPOINTS: Record<SuiNetwork, string> = {
  mainnet: 'https://graphql.mainnet.sui.io/graphql',
  testnet: 'https://graphql.testnet.sui.io/graphql',
  devnet: 'https://graphql.devnet.sui.io/graphql',
  localnet: 'http://127.0.0.1:9125/graphql',
};

const TRANSACTION_QUERY = `
  query JasonTransactionCheckpoint($digest: String!) {
    transaction(digest: $digest) {
      digest
      effects {
        status
        checkpoint { sequenceNumber }
      }
    }
  }
`;

const LATEST_CHECKPOINT_QUERY = `
  query JasonLatestCheckpoint {
    checkpoint { sequenceNumber }
  }
`;

const OBJECT_AT_CHECKPOINT_QUERY = `
  query JasonObjectAtCheckpoint($id: SuiAddress!, $checkpoint: UInt53!) {
    checkpoint(sequenceNumber: $checkpoint) {
      sequenceNumber
      query {
        object(address: $id) {
          address
          version
          digest
          asMoveObject {
            contents {
              type { repr }
              json
            }
          }
        }
      }
    }
  }
`;

type GraphQLResponse<T> = {
  data?: T | null;
  errors?: Array<{ message?: string }>;
};

type TransactionQuery = {
  transaction?: {
    digest?: string | null;
    effects?: {
      status?: string | null;
      checkpoint?: { sequenceNumber?: number | string | null } | null;
    } | null;
  } | null;
};

type LatestCheckpointQuery = {
  checkpoint?: { sequenceNumber?: number | string | null } | null;
};

type ObjectAtCheckpointQuery = {
  checkpoint?: {
    sequenceNumber?: number | string | null;
    query?: {
      object?: {
        address?: string | null;
        version?: number | string | null;
        digest?: string | null;
        asMoveObject?: {
          contents?: { type?: { repr?: string | null } | null; json?: unknown } | null;
        } | null;
      } | null;
    } | null;
  } | null;
};

export class JasonError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'JasonError';
    this.code = code;
  }
}

export class StaleStateError extends JasonError {
  readonly requestedVersion?: string;
  readonly receivedVersion?: number;
  readonly requestedCheckpoint?: number;
  readonly receivedCheckpoint?: number;

  constructor(state: {
    requestedVersion?: string;
    receivedVersion?: number;
    requestedCheckpoint?: number;
    receivedCheckpoint?: number;
  }) {
    const requested = state.requestedVersion !== undefined
      ? `requested: >= ${state.requestedVersion}`
      : `requested checkpoint: >= ${state.requestedCheckpoint}`;
    const received = state.receivedVersion === undefined
      ? state.requestedVersion !== undefined
        ? `received: not found at checkpoint ${state.receivedCheckpoint ?? 'not available'}`
        : `received checkpoint: ${state.receivedCheckpoint ?? 'not available'}`
      : `received: ${state.receivedVersion}`;
    super(`STALE STATE\n${requested}\n${received}\nwaiting...`, 'STALE_STATE');
    this.name = 'StaleStateError';
    this.requestedVersion = state.requestedVersion;
    this.receivedVersion = state.receivedVersion;
    this.requestedCheckpoint = state.requestedCheckpoint;
    this.receivedCheckpoint = state.receivedCheckpoint;
  }
}

export class JasonTimeoutError extends JasonError {
  constructor(message: string) {
    super(message, 'CONSISTENCY_TIMEOUT');
    this.name = 'JasonTimeoutError';
  }
}

export class Jason {
  readonly network: SuiNetwork;
  readonly graphqlUrl: string;
  readonly pollIntervalMs: number;
  readonly timeoutMs: number;

  readonly #fetch: typeof fetch;
  readonly #executor?: JasonOptions['executor'];
  readonly #fences = new Map<string, JasonConsistencyToken>();

  constructor(options: JasonOptions) {
    this.network = options.network;
    this.graphqlUrl = options.graphqlUrl ?? GRAPHQL_ENDPOINTS[options.network];
    this.pollIntervalMs = Math.max(100, options.pollIntervalMs ?? 600);
    this.timeoutMs = Math.max(this.pollIntervalMs, options.timeoutMs ?? 30_000);
    this.#fetch = (options.fetcher ?? globalThis.fetch).bind(globalThis);
    this.#executor = options.executor;

    if (!this.graphqlUrl) {
      throw new JasonError(`No GraphQL endpoint is configured for ${options.network}.`, 'INVALID_NETWORK');
    }
  }

  /**
   * Submit through the wallet or signer supplied by the application.
   * JASON never holds keys or silently chooses a wallet.
   */
  async execute<TReceipt = unknown>(
    transaction: SuiTransaction,
    executor?: (transaction: SuiTransaction) => Promise<TReceipt>,
  ): Promise<JasonTransaction<TReceipt>> {
    const submit = executor ?? this.#executor as
      | ((transaction: SuiTransaction) => Promise<TReceipt>)
      | undefined;
    if (!submit) {
      throw new JasonError(
        'No transaction executor is configured. Pass a wallet-backed executor to Jason or to execute().',
        'EXECUTOR_REQUIRED',
      );
    }

    const receipt = await submit(transaction);
    const digest = this.#extractDigest(receipt);
    return { digest, network: this.network, receipt };
  }

  /**
   * Wait until the transaction is indexed with its finalized checkpoint.
   */
  async consistent(
    transaction: JasonTransaction | JasonConsistencyToken | string,
    options: ConsistentOptions = {},
  ): Promise<JasonConsistencyToken> {
    const digest = this.#extractDigest(transaction);
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    const cached = this.#fences.get(digest);
    if (cached) return cached;

    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      this.#throwIfAborted(options.signal);
      const result = await this.#query<TransactionQuery>(TRANSACTION_QUERY, { digest }, options.signal);
      const tx = result.transaction;
      const checkpoint = this.#toCheckpoint(tx?.effects?.checkpoint?.sequenceNumber);

      if (tx?.digest && checkpoint !== undefined) {
        const status = tx.effects?.status?.toUpperCase();
        if (status !== 'SUCCESS') {
          throw new JasonError(
            `Transaction ${digest} was included at checkpoint ${checkpoint} with status ${status ?? 'UNKNOWN'}.`,
            'TRANSACTION_FAILED',
          );
        }
        const token: JasonConsistencyToken = {
          digest,
          network: this.network,
          checkpoint,
          status: 'SUCCESS',
        };
        this.#fences.set(digest, token);
        return token;
      }

      await this.#delay(this.pollIntervalMs, options.signal);
    }

    throw new JasonTimeoutError(
      `Transaction ${digest} was not visible in ${this.network} GraphQL within ${timeoutMs}ms. No state was returned.`,
    );
  }

  /**
   * Read an object at a finalized checkpoint no older than the supplied transaction.
   * The checkpoint and object are fetched as one GraphQL snapshot.
   */
  async read<TContent = unknown>(options: ReadOptionsByObject): Promise<JasonObject<TContent>> {
    return this.readObject<TContent>({
      id: options.object,
      after: options.after,
      minVersion: options.minVersion,
      signal: options.signal,
      onStale: options.onStale,
    });
  }

  /**
   * Poll checkpoint-pinned reads until both the causal and object-version guards pass.
   */
  async readObject<TContent = unknown>(
    options: ReadObjectOptions,
  ): Promise<JasonObject<TContent>> {
    const objectId = this.#normalizeAddress(options.id);
    const requestedVersion = options.minVersion === undefined
      ? undefined
      : this.#parseVersion(options.minVersion);
    const requestedCheckpoint = options.after === undefined
      ? undefined
      : (await this.consistent(options.after, { signal: options.signal })).checkpoint;
    const startedAt = Date.now();
    let lastStale: StaleState | undefined;

    while (Date.now() - startedAt < this.timeoutMs) {
      this.#throwIfAborted(options.signal);
      const checkpoint = await this.#latestCheckpoint(options.signal);

      if (requestedCheckpoint !== undefined && checkpoint < requestedCheckpoint) {
        lastStale = {
          objectId,
          requestedVersion: requestedVersion?.toString(),
          requestedCheckpoint,
          receivedCheckpoint: checkpoint,
        };
        options.onStale?.(lastStale);
        await this.#delay(this.pollIntervalMs, options.signal);
        continue;
      }

      const object = await this.#objectAtCheckpoint(objectId, checkpoint, options.signal);
      if (!object) {
        if (requestedVersion === undefined) {
          throw new JasonError(
            `Object ${objectId} does not exist at checkpoint ${checkpoint}.`,
            'OBJECT_NOT_FOUND',
          );
        }
        lastStale = {
          objectId,
          requestedVersion: requestedVersion.toString(),
          requestedCheckpoint,
          receivedCheckpoint: checkpoint,
        };
        options.onStale?.(lastStale);
        await this.#delay(this.pollIntervalMs, options.signal);
        continue;
      }

      if (requestedVersion !== undefined && BigInt(object.version) < requestedVersion) {
        lastStale = {
          objectId,
          requestedVersion: requestedVersion.toString(),
          receivedVersion: object.version,
          requestedCheckpoint,
          receivedCheckpoint: checkpoint,
        };
        options.onStale?.(lastStale);
        await this.#delay(this.pollIntervalMs, options.signal);
        continue;
      }

      return object as JasonObject<TContent>;
    }

    if (requestedVersion !== undefined || requestedCheckpoint !== undefined) {
      throw new StaleStateError({
        requestedVersion: requestedVersion?.toString(),
        receivedVersion: lastStale?.receivedVersion,
        requestedCheckpoint,
        receivedCheckpoint: lastStale?.receivedCheckpoint,
      });
    }
    throw new JasonTimeoutError(`Could not read object ${objectId} within ${this.timeoutMs}ms.`);
  }

  async #latestCheckpoint(signal?: AbortSignal): Promise<number> {
    const result = await this.#query<LatestCheckpointQuery>(LATEST_CHECKPOINT_QUERY, {}, signal);
    const checkpoint = this.#toCheckpoint(result.checkpoint?.sequenceNumber);
    if (checkpoint === undefined) {
      throw new JasonError('The RPC did not return a latest checkpoint.', 'INVALID_RPC_RESPONSE');
    }
    return checkpoint;
  }

  async #objectAtCheckpoint(
    objectId: string,
    checkpoint: number,
    signal?: AbortSignal,
  ): Promise<JasonObject | null> {
    const result = await this.#query<ObjectAtCheckpointQuery>(
      OBJECT_AT_CHECKPOINT_QUERY,
      { id: objectId, checkpoint },
      signal,
    );
    const snapshot = result.checkpoint;
    const object = snapshot?.query?.object;
    if (!snapshot || !object) return null;

    const version = this.#toCheckpoint(object.version);
    const readCheckpoint = this.#toCheckpoint(snapshot.sequenceNumber);
    if (version === undefined || readCheckpoint === undefined || !object.address || !object.digest) {
      throw new JasonError('The RPC returned an incomplete object snapshot.', 'INVALID_RPC_RESPONSE');
    }

    return {
      objectId: object.address,
      version,
      digest: object.digest,
      checkpoint: readCheckpoint,
      type: object.asMoveObject?.contents?.type?.repr ?? null,
      content: (object.asMoveObject?.contents?.json ?? null) as unknown,
    };
  }

  async #query<T>(
    query: string,
    variables: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<T> {
    const response = await this.#fetch(this.graphqlUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal,
    });

    if (!response.ok) {
      throw new JasonError(
        `Sui GraphQL returned HTTP ${response.status}: ${response.statusText || 'request failed'}.`,
        'RPC_HTTP_ERROR',
      );
    }

    const payload = await response.json() as GraphQLResponse<T>;
    if (payload.errors?.length) {
      const detail = payload.errors.map((error) => error.message).filter(Boolean).join('; ');
      throw new JasonError(`Sui GraphQL query failed${detail ? `: ${detail}` : '.'}`, 'RPC_QUERY_ERROR');
    }
    if (!payload.data) {
      throw new JasonError('Sui GraphQL returned an empty response.', 'INVALID_RPC_RESPONSE');
    }
    return payload.data;
  }

  #extractDigest(transaction: unknown): string {
    const digest = typeof transaction === 'string'
      ? transaction
      : transaction && typeof transaction === 'object' && 'digest' in transaction
        ? (transaction as { digest?: unknown }).digest
        : undefined;
    if (typeof digest !== 'string' || digest.trim().length === 0) {
      throw new JasonError('A Sui transaction digest is required.', 'INVALID_DIGEST');
    }

    if (
      transaction &&
      typeof transaction === 'object' &&
      'network' in transaction &&
      (transaction as { network?: unknown }).network !== this.network
    ) {
      throw new JasonError(
        `Transaction network does not match this Jason client (${this.network}).`,
        'NETWORK_MISMATCH',
      );
    }
    return digest;
  }

  #normalizeAddress(address: string): string {
    const normalized = address.trim().toLowerCase().replace(/^0x/, '');
    if (!/^[0-9a-f]{1,64}$/.test(normalized)) {
      throw new JasonError('Object ID must be a hexadecimal Sui address.', 'INVALID_OBJECT_ID');
    }
    return `0x${normalized.padStart(64, '0')}`;
  }

  #parseVersion(version: string | number | bigint): bigint {
    if (typeof version === 'number' && (!Number.isSafeInteger(version) || version < 0)) {
      throw new JasonError('minVersion must be a non-negative safe integer or decimal string.', 'INVALID_VERSION');
    }
    const value = String(version);
    if (!/^\d+$/.test(value)) {
      throw new JasonError('minVersion must be a non-negative integer.', 'INVALID_VERSION');
    }
    return BigInt(value);
  }

  #toCheckpoint(value: number | string | null | undefined): number | undefined {
    if (value === null || value === undefined) return undefined;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
  }

  #throwIfAborted(signal?: AbortSignal) {
    if (signal?.aborted) {
      throw signal.reason instanceof Error ? signal.reason : new DOMException('The operation was aborted.', 'AbortError');
    }
  }

  #delay(ms: number, signal?: AbortSignal): Promise<void> {
    this.#throwIfAborted(signal);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, ms);
      const abort = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        reject(signal?.reason instanceof Error ? signal.reason : new DOMException('The operation was aborted.', 'AbortError'));
      };
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
}

export const NETWORK_GRAPHQL_ENDPOINTS = GRAPHQL_ENDPOINTS;
