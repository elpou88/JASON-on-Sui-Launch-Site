import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronRight, CircleAlert, Clock3, Copy, Database, LoaderCircle, Radio, ShieldCheck, Terminal, Zap } from 'lucide-react';
import { Jason, type StaleState } from '@workspace/jason-consistency';
import './consistency-page.css';

type ReadResult = Awaited<ReturnType<InstanceType<typeof Jason>['readObject']>>;

const causalExample = `import { Jason } from '@workspace/jason-consistency';

const jason = new Jason({
  network: 'mainnet',
  executor: (transaction) =>
    wallet.signAndExecuteTransaction({ transaction }),
});

const tx = await jason.execute(transaction);
await jason.consistent(tx);
const position = await jason.read({
  object: positionId,
  after: tx,
});`;

function formatJson(value: unknown) {
  return JSON.stringify(value, (_key, item) => (
    typeof item === 'bigint' ? item.toString() : item
  ), 2);
}

export default function ConsistencyPage() {
  const jason = useMemo(() => new Jason({ network: 'mainnet' }), []);
  const [objectId, setObjectId] = useState('');
  const [minimumVersion, setMinimumVersion] = useState('');
  const [transactionDigest, setTransactionDigest] = useState('');
  const [result, setResult] = useState<ReadResult | null>(null);
  const [stale, setStale] = useState<StaleState | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'JASON Consistency SDK — Causal State for Sui';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  async function handleRead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = objectId.trim();
    if (!id || loading) return;

    setLoading(true);
    setError('');
    setStale(null);
    setResult(null);
    try {
      const minVersion = minimumVersion.trim() ? Number(minimumVersion) : undefined;
      if (minVersion !== undefined && (!Number.isSafeInteger(minVersion) || minVersion < 0)) {
        throw new Error('Minimum version must be a non-negative whole number.');
      }
      const read = await jason.readObject({
        id,
        ...(minVersion === undefined ? {} : { minVersion }),
        ...(transactionDigest.trim() ? { after: transactionDigest.trim() } : {}),
        onStale: (eventDetails) => setStale(eventDetails),
      });
      setResult(read);
      setStale(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The object read failed. Try again.');
    } finally {
      setLoading(false);
    }
  }

  async function copyExample() {
    try {
      await navigator.clipboard.writeText(causalExample);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const output = result ? formatJson(result) : '';

  return (
    <main className="jc-page">
      <div className="jc-backdrop" aria-hidden="true">
        <div className="jc-orbit jc-orbit-one" />
        <div className="jc-orbit jc-orbit-two" />
        <div className="jc-grid" />
      </div>

      <header className="jc-topbar" id="top">
        <a className="jc-brand" href="/" aria-label="JASON on Sui home">
          <span className="jc-brand-mark"><Radio size={17} strokeWidth={2.2} /></span>
          <span>JASON<span className="jc-brand-on"> on Sui</span></span>
        </a>
        <div className="jc-top-status"><span className="jc-live-dot" /> SUI MAINNET <span className="jc-status-sep">/</span> CONSISTENCY SDK</div>
        <a className="jc-top-link" href="#live-read">Try a live read <ChevronRight size={14} /></a>
      </header>

      <section className="jc-hero">
        <div className="jc-hero-copy">
          <div className="jc-eyebrow"><span>01</span><i /> CAUSAL CONSISTENCY FOR SUI</div>
          <h1>Read the state<br />your <em>transaction</em><br />actually made.</h1>
          <p className="jc-lede">A wallet-approved transaction is not the end of the story. JASON waits until Sui can see it, then reads object state from a checkpoint at least as new.</p>
          <div className="jc-hero-actions">
            <a className="jc-button-primary" href="#live-read">Read an object <ArrowRight size={16} /></a>
            <a className="jc-text-link" href="#how-it-works">See how it works <ArrowDown size={14} /></a>
          </div>
          <div className="jc-proofline">
            <span><ShieldCheck size={15} /> No freshness guesswork</span>
            <span className="jc-proof-divider" />
            <span><Zap size={15} /> One causal read</span>
          </div>
        </div>

        <div className="jc-hero-visual" aria-label="Causal read sequence: wallet transaction, checkpoint visibility, pinned object state">
          <div className="jc-visual-top"><span>CAUSAL READ PATH</span><span className="jc-coordinate">SUI / 01</span></div>
          <div className="jc-visual-track">
            <div className="jc-track-line"><span /></div>
            <div className="jc-track-node jc-node-transaction">
              <div className="jc-node-icon"><Zap size={19} /></div>
              <div className="jc-node-copy"><small>01 / WALLET</small><strong>Transaction approved</strong><span>Execution returns a digest</span></div>
              <span className="jc-node-signal">SIGNED</span>
            </div>
            <div className="jc-track-node jc-node-checkpoint">
              <div className="jc-node-icon"><Clock3 size={19} /></div>
              <div className="jc-node-copy"><small>02 / GRAPHQL</small><strong>Checkpoint visible</strong><span>JASON waits for the transaction</span></div>
              <span className="jc-node-signal">SYNCING</span>
            </div>
            <div className="jc-track-node jc-node-state">
              <div className="jc-node-icon"><Database size={19} /></div>
              <div className="jc-node-copy"><small>03 / OBJECT</small><strong>State pinned</strong><span>Read from a fresh-enough checkpoint</span></div>
              <span className="jc-node-signal">CAUSAL</span>
            </div>
          </div>
          <div className="jc-visual-foot"><span className="jc-foot-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span><span>ORDERED BY CAUSE, NOT CHANCE</span></div>
        </div>
      </section>

      <section className="jc-friction" id="how-it-works">
        <div className="jc-section-index"><span>THE PROBLEM</span><span>02 — 03</span></div>
        <div className="jc-friction-content">
          <h2>Execution succeeded.<br /><span>Did your read catch up?</span></h2>
          <div className="jc-friction-aside">
            <p>On a distributed chain, a transaction response and an indexed object read can arrive at different times. Read too soon and the application sees yesterday’s state.</p>
            <p className="jc-friction-answer"><b>JASON makes the ordering explicit.</b> Pass the transaction result as <code>after</code>. The SDK waits for its checkpoint, then serves the object from a checkpoint-pinned read.</p>
          </div>
        </div>
        <div className="jc-before-after">
          <div className="jc-read-lane jc-lane-fragile">
            <span className="jc-lane-label">WITHOUT A CAUSAL BOUND</span>
            <div className="jc-lane-sequence"><strong>Write</strong><span className="jc-lane-dash" /><b>?</b><span className="jc-lane-dash" /><strong>Read</strong></div>
            <p>A successful response, followed by a read that may still be stale.</p>
            <span className="jc-lane-result">FRESHNESS UNKNOWN</span>
          </div>
          <div className="jc-lane-arrow"><ArrowRight size={19} /></div>
          <div className="jc-read-lane jc-lane-jason">
            <span className="jc-lane-label">WITH JASON</span>
            <div className="jc-lane-sequence"><strong>Write</strong><span className="jc-lane-dash" /><b className="jc-checkpoint-mark">CP</b><span className="jc-lane-dash" /><strong>Read ≥ CP</strong></div>
            <p>Read-after-write, with checkpoint visibility handled for you.</p>
            <span className="jc-lane-result">CAUSAL ORDER GUARANTEED</span>
          </div>
        </div>
      </section>

      <section className="jc-code-section">
        <div className="jc-code-intro">
          <div className="jc-section-index"><span>THE INTEGRATION</span><span>01 API</span></div>
          <h2>Pass the cause.<br /><span>Get the state.</span></h2>
          <p>Keep your wallet flow. Give the read its transaction result and let the SDK handle checkpoint visibility.</p>
          <div className="jc-code-callout"><span className="jc-callout-index">↳</span><span>No retry loops to tune. No checkpoint polling in your app. No guessing when state is fresh.</span></div>
        </div>
        <div className="jc-code-window">
          <div className="jc-code-chrome">
            <div className="jc-window-lights"><i /><i /><i /></div>
            <span><Terminal size={13} /> causal-read.ts</span>
            <button type="button" onClick={copyExample} className="jc-copy-button" aria-label={copied ? 'Code copied' : 'Copy code example'}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'COPIED' : 'COPY'}
            </button>
          </div>
          <pre className="jc-code"><code>{causalExample.split('\n').map((line, index) => (
            <span className="jc-code-line" key={`${index}-${line}`}><i>{String(index + 1).padStart(2, '0')}</i><span>{line || ' '}</span></span>
          ))}</code></pre>
          <div className="jc-code-note"><span className="jc-code-note-dot" /> `after` accepts the transaction result or its digest.</div>
        </div>
      </section>

      <section className="jc-contract">
        <div className="jc-section-index"><span>THE CONTRACT</span><span>03 — 03</span></div>
        <div className="jc-contract-grid">
          <div className="jc-contract-lead">
            <h2>One read.<br /><span>A clear bound.</span></h2>
            <p>Ask for the object you need. Optionally set a minimum version, or anchor the read to a transaction. JASON returns what it actually read.</p>
          </div>
          <div className="jc-contract-detail">
            <span className="jc-contract-symbol">01</span><div><h3>Checkpoint-aware</h3><p>With <code>after</code>, JASON resolves the transaction’s checkpoint before reading.</p></div>
          </div>
          <div className="jc-contract-detail">
            <span className="jc-contract-symbol">02</span><div><h3>State you can inspect</h3><p>Object ID, version, checkpoint, digest, type, and content in the result.</p></div>
          </div>
          <div className="jc-contract-detail">
            <span className="jc-contract-symbol">03</span><div><h3>Stale signals included</h3><p>Observe requested and received versions and checkpoints through <code>onStale</code>.</p></div>
          </div>
        </div>
      </section>

      <section className="jc-live-section" id="live-read">
        <div className="jc-live-header">
          <div><div className="jc-eyebrow"><span>LIVE PROBE</span><i /> REAL MAINNET READ</div><h2>Ask the chain.<br /><em>See the checkpoint.</em></h2></div>
          <p>Query a Sui object using the JASON SDK. This sends a real mainnet request; no sample output is prefilled.</p>
        </div>
        <div className="jc-probe">
          <form id="jc-live-form" className="jc-probe-form" onSubmit={handleRead}>
            <div className="jc-form-head"><span><span className="jc-live-dot" /> MAINNET OBJECT READ</span><span>READ_OBJECT</span></div>
            <label className="jc-field jc-field-object">
              <span>OBJECT ID <b>REQUIRED</b></span>
              <input value={objectId} onChange={(event) => setObjectId(event.target.value)} placeholder="0x…" required spellCheck={false} autoComplete="off" />
            </label>
            <div className="jc-form-row">
              <label className="jc-field">
                <span>MINIMUM VERSION <small>OPTIONAL</small></span>
                <input value={minimumVersion} onChange={(event) => setMinimumVersion(event.target.value)} placeholder="e.g. 12" inputMode="numeric" />
              </label>
              <label className="jc-field">
                <span>AFTER TRANSACTION DIGEST <small>OPTIONAL</small></span>
                <input value={transactionDigest} onChange={(event) => setTransactionDigest(event.target.value)} placeholder="Transaction digest" spellCheck={false} autoComplete="off" />
              </label>
            </div>
            <div className="jc-form-explain"><span>↳</span> Digest supplied? JASON waits for that transaction’s checkpoint before reading.</div>
            <button className="jc-submit" type="submit" disabled={loading || !objectId.trim()}>
              {loading ? <><LoaderCircle className="jc-spinner" size={16} /> READING CHECKPOINT…</> : <>READ OBJECT <ArrowRight size={16} /></>}
            </button>
            <p className="jc-form-foot">Requests go directly through <code>@workspace/jason-consistency</code> on mainnet.</p>
          </form>

          <div className={`jc-output ${loading ? 'is-loading' : ''}`} aria-live="polite" aria-busy={loading}>
            <div className="jc-output-head"><span><i /> RESPONSE</span><span>{loading ? stale ? 'STALE — WAITING' : 'IN FLIGHT' : result ? 'READ COMPLETE' : error ? 'REQUEST ERROR' : stale ? 'STALE SIGNAL' : 'AWAITING QUERY'}</span></div>
            {loading && stale ? (
              <div className="jc-stale-state" role="status">
                <div className="jc-state-heading"><CircleAlert size={17} /><span>STALE STATE — WAITING</span></div>
                <p>JASON will not return this observation. It is waiting for the requested version or checkpoint.</p>
                <StaleDetails state={stale} />
              </div>
            ) : loading ? (
              <div className="jc-loading-state">
                <div className="jc-skeleton jc-skeleton-short" /><div className="jc-skeleton" /><div className="jc-skeleton jc-skeleton-mid" />
                <div className="jc-loading-caption"><span className="jc-live-dot" /> Resolving transaction checkpoint and reading pinned state</div>
              </div>
            ) : error && stale ? (
              <div className="jc-stale-state">
                <div className="jc-state-heading"><CircleAlert size={17} /><span>STALE STATE — WAIT ENDED</span></div>
                <p>{error}</p>
                <StaleDetails state={stale} />
              </div>
            ) : error ? (
              <div className="jc-message-state jc-error-state"><CircleAlert size={20} /><div><strong>Read could not complete</strong><p>{error}</p><button type="submit" form="jc-live-form">Try again</button></div></div>
            ) : stale ? (
              <div className="jc-stale-state">
                <div className="jc-state-heading"><CircleAlert size={17} /><span>STALE OBSERVATION</span></div>
                <p>The SDK reported a stale read while resolving this request.</p>
                <StaleDetails state={stale} />
              </div>
            ) : result ? (
              <div className="jc-result-state">
                <div className="jc-result-meta">
                  <div><small>OBJECT</small><strong title={result.objectId}>{result.objectId}</strong></div>
                  <div><small>VERSION</small><strong>{String(result.version)}</strong></div>
                  <div><small>CHECKPOINT</small><strong>{String(result.checkpoint)}</strong></div>
                  <div><small>TYPE</small><strong title={result.type ?? undefined}>{result.type ?? 'not a Move object'}</strong></div>
                </div>
                <div className="jc-result-body-label"><span>ACTUAL SDK RESPONSE</span><span>{result.digest}</span></div>
                <pre className="jc-result-json">{output}</pre>
              </div>
            ) : (
              <div className="jc-empty-state"><div className="jc-empty-mark"><Database size={21} /></div><strong>No read requested</strong><p>Enter an object ID to inspect its live mainnet state.</p><span>YOUR RESULT WILL APPEAR HERE</span></div>
            )}
          </div>
        </div>
      </section>

      <footer className="jc-footer">
        <a className="jc-brand" href="/" aria-label="JASON on Sui home"><span className="jc-brand-mark"><Radio size={16} /></span><span>JASON<span className="jc-brand-on"> on Sui</span></span></a>
        <span>CAUSAL READS FOR SUI APPLICATIONS</span>
        <a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>BACK TO TOP <ArrowDown size={13} /></a>
      </footer>
    </main>
  );
}

function StaleDetails({ state }: { state: StaleState }) {
  return (
    <dl>
      {state.requestedVersion !== undefined && <div><dt>Requested version</dt><dd>&gt;= {state.requestedVersion}</dd></div>}
      {state.receivedVersion !== undefined && <div><dt>Received version</dt><dd>{state.receivedVersion}</dd></div>}
      {state.requestedCheckpoint !== undefined && <div><dt>Requested checkpoint</dt><dd>&gt;= {state.requestedCheckpoint}</dd></div>}
      <div><dt>Received checkpoint</dt><dd>{state.receivedCheckpoint}</dd></div>
    </dl>
  );
}
