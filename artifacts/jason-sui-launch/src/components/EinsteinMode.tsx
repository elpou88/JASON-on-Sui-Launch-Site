import { FormEvent, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, BadgeCheck, BrainCircuit, Check, ChevronRight, CircleAlert, Fingerprint, Gauge, KeyRound, Layers3, LockKeyhole, Network, Radar, Send, ShieldCheck, Sparkles, WalletCards } from 'lucide-react';
import { useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { loadCasinoConfig } from '@/lib/casino-config';
import { runJasonAgent, type JasonDomain } from '@/lib/jason-agent';
import { suiExpertTopics } from '@/lib/jason-sui-knowledge';

type AgentMessage = {
  id: number;
  role: 'agent' | 'user';
  text: string;
  sources?: string[];
  domains?: JasonDomain[];
  suggestions?: string[];
};

const casinoConfig = loadCasinoConfig();

const starterPrompts = [
  { label: 'Check the House', prompt: 'Is the casino safe right now?', intent: 'casino' },
  { label: 'Find my next run', prompt: 'What should I do on Sui today?', intent: 'missions' },
  { label: 'Read the trend', prompt: 'What is trending across Sui, betting, and GTA?', intent: 'trends' },
  { label: 'Explain Sui objects', prompt: 'Explain owned, shared, and immutable Sui objects.', intent: 'objects' },
  { label: 'Read a PTB', prompt: 'Explain how to safely review a programmable transaction block.', intent: 'ptbs' },
  { label: 'Verify a package', prompt: 'How do I verify a published Sui Move package before signing?', intent: 'packages' },
];

const lifecycle = [
  { label: 'Enter', detail: 'Read the room', copy: 'Establish identity, network, and the evidence boundary before an action is even considered.' },
  { label: 'Compete', detail: 'Build signal', copy: 'Use public missions and verifiable work to earn context without promising a return.' },
  { label: 'Negotiate', detail: 'Set terms', copy: 'Make permissions, limits, and counterparties explicit before a route is prepared.' },
  { label: 'Trade', detail: 'Preview first', copy: 'Review objects, effects, gas, and the wallet approval preview. JASON never signs.' },
  { label: 'Challenge', detail: 'Stress test', copy: 'Try the claim against package lineage, risk controls, and the missing-evidence list.' },
  { label: 'Learn', detail: 'Keep memory', copy: 'Record what was observed locally so the next explanation starts with better context.' },
  { label: 'Evolve', detail: 'Change by proof', copy: 'Update strategy only when new evidence earns the right to change the agent passport.' },
];

const passportViews = ['overview', 'guardrails'] as const;
type PassportView = (typeof passportViews)[number];

export default function EinsteinMode() {
  const connection = useWalletConnection();
  const account = connection.account;
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messageId, setMessageId] = useState(1);
  const [activeStage, setActiveStage] = useState(0);
  const [passportView, setPassportView] = useState<PassportView>('overview');
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 0,
      role: 'agent',
      text: 'I am JASON: a local Sui expert system built into this world. I understand objects, Move, PTBs, wallets, gas, packages, tokens, and safety boundaries—then connect that knowledge to the casino, betting, missions, and GTA/Q5. Ask me anything.',
      sources: ['Local Sui curriculum', 'Evidence-first ruleset', 'No-custody design'],
    },
  ]);

  const status = useMemo(() => {
    if (!casinoConfig.enabled) return { label: 'CASINO / FAIL-CLOSED', tone: 'warning' };
    return { label: `CASINO / ${casinoConfig.network?.toUpperCase()} CONFIGURED`, tone: 'ready' };
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    const response = runJasonAgent(trimmed, { casinoConfig, walletAddress: account?.address });
    const nextId = messageId + 1;
    setMessageId(nextId + 1);
    setMessages((current) => [
      ...current,
      { id: nextId, role: 'user', text: trimmed },
      { id: nextId + 1, role: 'agent', text: response.text, sources: response.sources, domains: response.domains, suggestions: response.suggestions },
    ]);
    setInput('');
  };

  const usePrompt = (prompt: string) => {
    setInput(prompt);
    window.setTimeout(() => document.getElementById('jason-input')?.focus(), 0);
  };

  return (
    <section id="jason-agent" className="einstein-mode border-y border-white/10" aria-labelledby="jason-agent-heading">
      <div className="einstein-mode-orbit einstein-mode-orbit-pink" aria-hidden="true" />
      <div className="einstein-mode-orbit einstein-mode-orbit-blue" aria-hidden="true" />
      <div className="section-wrap py-20 sm:py-28">
        <div className="einstein-mode-header">
          <div>
            <div className="flex items-center gap-3">
               <span className="einstein-mode-pulse"><BrainCircuit size={15} /></span>
              <span className="mono text-[10px] text-[#ddff3f]">JASON / LOCAL AGENT</span>
            </div>
            <h2 id="jason-agent-heading" className="display mt-5 max-w-4xl text-7xl leading-[.78] text-[#f7f8ff] sm:text-9xl">
              ASK THE<br /><span className="text-[#ddff3f]">CHAIN.</span><br /><span className="text-[#67c7ff]">NOT THE HYPE.</span>
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#b4bdbe] sm:text-lg">
              A local Sui expert that explains how the chain works, verifies what can be proven, and makes the next safe move clear. No custody. No autonomous bets. No external AI API.
            </p>
          </div>
          <div className="einstein-mode-manifesto">
            <span className="mono text-[9px] text-[#ff2dbd]">AGENT MANIFESTO</span>
            <p className="mt-4 text-xl leading-tight text-[#f7f8ff]">Evidence first.<br />Wallets stay yours.<br />The House stays accountable.</p>
            <div className="mt-6 flex items-center gap-2 text-[#ddff3f]"><ShieldCheck size={16} /><span className="mono text-[9px]">LOCAL / EXPLAINABLE / FAIL-CLOSED</span></div>
          </div>
        </div>

        <section className="einstein-mode-passport" aria-labelledby="jason-passport-heading">
          <div className="einstein-mode-passport-top">
            <div>
              <div className="einstein-mode-kicker"><Fingerprint size={13} /> AGENT PASSPORT / LOCAL RUNTIME</div>
              <h3 id="jason-passport-heading">Know the agent<br /><span>before the action.</span></h3>
              <p>One legible surface for identity, capital, strategy, permissions, risk, memory, positions, and reputation. Values stay local until a fresh public read says otherwise.</p>
            </div>
            <div className="einstein-mode-passport-switcher" role="tablist" aria-label="Passport view">
              {passportViews.map((view) => (
                <button
                  type="button"
                  key={view}
                  role="tab"
                  aria-selected={passportView === view}
                  className={passportView === view ? 'is-active' : ''}
                  onClick={() => setPassportView(view)}
                  data-testid={`button-passport-${view}`}
                >
                  {view === 'overview' ? 'Overview' : 'Guardrails'}
                </button>
              ))}
            </div>
          </div>

          {passportView === 'overview' ? (
            <div className="einstein-mode-passport-grid">
              <article className="passport-identity passport-feature-card">
                <div className="passport-card-head"><span className="einstein-mode-kicker">IDENTITY / 00</span><BadgeCheck size={16} /></div>
                <div className="passport-avatar"><BrainCircuit size={26} /></div>
                <div className="passport-identity-name">JASON <span>LOCAL AGENT</span></div>
                <p>Evidence-first Sui operator for the House, missions, and builder workflows.</p>
                <div className="passport-chip-row"><span>DETERMINISTIC</span><span>EXPLAINABLE</span><span>NO CUSTODY</span></div>
                <div className="passport-fingerprint"><span>FINGERPRINT</span><strong>LOCAL / 7F-04-A1</strong><ArrowUpRight size={14} /></div>
              </article>

              <article className="passport-capital passport-feature-card">
                <div className="passport-card-head"><span className="einstein-mode-kicker">CAPITAL / READ-ONLY</span><WalletCards size={16} /></div>
                <div className="passport-metric-label">AVAILABLE CONTEXT</div>
                <div className="passport-capital-value">— <small>not loaded</small></div>
                <p>No live balance or position claim is made in this local surface. Connect a public address only when a read needs to be personalized.</p>
                <div className="passport-capital-line"><span>SPEND AUTHORITY</span><strong>NONE</strong></div>
                <div className="passport-capital-line"><span>WAGER AUTHORITY</span><strong>BLOCKED</strong></div>
              </article>

              <div className="passport-stack">
                <article className="passport-data-card"><div className="passport-card-head"><span className="einstein-mode-kicker">STRATEGY</span><Gauge size={15} /></div><strong>Evidence over velocity</strong><p>Inspect → simulate → preview → approve.</p><span className="passport-state state-blue">ACTIVE POLICY</span></article>
                <article className="passport-data-card"><div className="passport-card-head"><span className="einstein-mode-kicker">PERMISSIONS</span><KeyRound size={15} /></div><strong>Explain, never sign</strong><p>Public context only. Wallet stays in control.</p><span className="passport-state state-lime">USER-OWNED</span></article>
              </div>
              <div className="passport-stack">
                <article className="passport-data-card"><div className="passport-card-head"><span className="einstein-mode-kicker">RISK</span><ShieldCheck size={15} /></div><strong>Fail closed</strong><p>Stale or missing reads stop the route.</p><span className="passport-state state-pink">GUARDED</span></article>
                <article className="passport-data-card"><div className="passport-card-head"><span className="einstein-mode-kicker">MEMORY</span><Layers3 size={15} /></div><strong>Session-local</strong><p>Conversation context stays in this browser.</p><span className="passport-state state-blue">NO TRAINING</span></article>
              </div>
              <article className="passport-data-card passport-wide-card"><div className="passport-card-head"><span className="einstein-mode-kicker">POSITIONS / REPUTATION</span><Activity size={15} /></div><div className="passport-wide-grid"><div><strong>No positions loaded</strong><p>Nothing here is a live portfolio or custody view.</p></div><div><strong>Reputation: unscored</strong><p>Proof accrues through public work, not invented points.</p></div><span className="passport-state state-muted">WAITING FOR EVIDENCE</span></div></article>
            </div>
          ) : (
            <div className="einstein-mode-guardrails">
              <div className="guardrail-intro"><span className="einstein-mode-kicker">BOUNDARY CHECK / ALWAYS ON</span><h4>The local edge is the feature.</h4><p>JASON can explain, classify, and prepare a review. It cannot custody funds, invent live chain state, choose a wager, or autonomously sign a transaction.</p></div>
              <div className="guardrail-list">
                {['Public wallet address only', 'No private keys or seed phrases', 'No external model or AI API', 'No autonomous signing or bets', 'Casino and trade routes fail closed'].map((item, index) => <div key={item} className="guardrail-row"><span>0{index + 1}</span><Check size={14} /><strong>{item}</strong><small>ENFORCED LOCALLY</small></div>)}
              </div>
            </div>
          )}

          <div className="einstein-mode-lifecycle">
            <div className="lifecycle-heading"><span className="einstein-mode-kicker">LIFECYCLE / 07 STATES</span><span className="lifecycle-active"><span />{lifecycle[activeStage].label.toUpperCase()} / {lifecycle[activeStage].detail.toUpperCase()}</span></div>
            <div className="lifecycle-track" role="tablist" aria-label="JASON lifecycle">
              {lifecycle.map((stage, index) => <button type="button" role="tab" aria-selected={activeStage === index} className={activeStage === index ? 'is-active' : ''} key={stage.label} onClick={() => setActiveStage(index)} data-testid={`button-lifecycle-${stage.label.toLowerCase()}`}><span>{String(index + 1).padStart(2, '0')}</span>{stage.label}</button>)}
            </div>
            <div className="lifecycle-detail"><div className="lifecycle-detail-index">0{activeStage + 1}</div><div><strong>{lifecycle[activeStage].label} / {lifecycle[activeStage].detail}</strong><p>{lifecycle[activeStage].copy}</p></div><div className="lifecycle-progress"><span style={{ width: `${((activeStage + 1) / lifecycle.length) * 100}%` }} /></div></div>
          </div>
        </section>

        <div className="einstein-mode-grid mt-12">
          <div className="einstein-mode-console">
            <div className="einstein-mode-console-top">
              <div className="flex items-center gap-3"><Radar size={17} className="text-[#67c7ff]" /><span className="mono text-[9px] text-[#f7f8ff]">JASON / SUI EXPERT CONSOLE</span></div>
              <span className={`einstein-mode-status ${status.tone}`}><span />{status.label}</span>
            </div>
            <div className="einstein-mode-feed" aria-live="polite">
              {messages.map((message) => (
                <article key={message.id} className={`einstein-mode-message ${message.role}`}>
                  <div className="einstein-mode-message-meta">
                    {message.role === 'agent' ? <><Sparkles size={12} /> JASON</> : <>YOU / SESSION</>}
                  </div>
                  {message.domains && <div className="jason-domain-row">{message.domains.map((domain) => <span key={domain}>{domain}</span>)}</div>}
                  <p>{message.text}</p>
                  {message.sources && (
                    <div className="einstein-mode-sources">
                      {message.sources.map((source) => <span key={source}><Check size={11} />{source}</span>)}
                    </div>
                  )}
                   {message.suggestions && <div className="jason-suggestion-row">{message.suggestions.map((suggestion) => <button data-testid={`button-suggestion-${suggestion.slice(0, 18).replace(/\W+/g, '-').toLowerCase()}`} type="button" key={suggestion} onClick={() => usePrompt(suggestion)}>{suggestion}</button>)}</div>}
                </article>
              ))}
            </div>
            <form className="einstein-mode-input-row" onSubmit={submit}>
               <input data-testid="input-jason-question" id="jason-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask JASON about Sui, the House, or your next run…" aria-label="Ask JASON a question" />
               <button data-testid="button-send-question" type="submit" aria-label="Send question"><Send size={16} /></button>
            </form>
          </div>

          <aside className="einstein-mode-rail">
            <div className="einstein-mode-rail-card">
              <div className="flex items-center justify-between gap-3"><span className="mono text-[9px] text-[#67c7ff]">TRY A QUERY</span><Network size={15} className="text-[#67c7ff]" /></div>
              <div className="mt-4 grid gap-2">
                 {starterPrompts.map((item) => <button data-testid={`button-prompt-${item.intent}`} type="button" key={item.intent} className="einstein-mode-prompt" onClick={() => usePrompt(item.prompt)}><span>{item.label}</span><ChevronRight size={14} /></button>)}
              </div>
            </div>
            <div className="einstein-mode-rail-card jason-curriculum-card">
              <div className="flex items-center justify-between gap-3"><span className="mono text-[9px] text-[#ddff3f]">SUI EXPERT PACK</span><BrainCircuit size={15} className="text-[#ddff3f]" /></div>
              <p className="jason-curriculum-intro">Local curriculum loaded. JASON reasons from chain primitives before it talks product hype.</p>
              <div className="jason-curriculum-list">
                 {suiExpertTopics.map((item) => <button data-testid={`button-topic-${item.topic}`} type="button" key={item.topic} onClick={() => usePrompt(`Explain ${item.label.toLowerCase()} in Sui.`)}><span>{item.label}</span><small>{item.detail}</small></button>)}
              </div>
            </div>
            <div className="einstein-mode-rail-card">
              <span className="mono text-[9px] text-[#ff2dbd]">SESSION SIGNALS</span>
              <div className="mt-4 grid gap-3">
                {[
                  [<LockKeyhole size={15} />, 'No private keys', 'Never requested'],
                  [<CircleAlert size={15} />, 'Casino gate', casinoConfig.enabled ? 'Config present / live read required' : 'Not configured / blocked'],
                  [<Sparkles size={15} />, 'Mission lane', 'Open to everyone'],
                ].map(([icon, label, value]) => <div key={label as string} className="einstein-mode-signal"><span>{icon}</span><div><strong>{label}</strong><small>{value}</small></div></div>)}
              </div>
            </div>
            <div className={`einstein-mode-wallet ${account ? 'is-connected' : ''}`}>
               {account ? <><WalletCards size={18} /><div><span className="mono text-[9px] text-[#ddff3f]">PUBLIC WALLET SESSION</span><strong data-testid="text-wallet-address">{account.address.slice(0, 8)}…{account.address.slice(-6)}</strong></div></> : <><WalletCards size={18} /><div><span className="mono text-[9px] text-[#67c7ff]">OPTIONAL / READ ONLY</span><strong>Connect to personalize</strong></div><button data-testid="button-connect-wallet" type="button" onClick={() => setWalletPickerOpen(true)} className="einstein-mode-wallet-button">Connect</button></>}
              <ConnectModal open={walletPickerOpen && !account} />
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}