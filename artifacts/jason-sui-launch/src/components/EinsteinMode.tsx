import { FormEvent, useMemo, useState } from 'react';
import { BrainCircuit, Check, ChevronRight, CircleAlert, LockKeyhole, Network, Radar, Send, ShieldCheck, Sparkles, WalletCards, X } from 'lucide-react';
import { useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { loadCasinoConfig } from '@/lib/casino-config';

type AgentMessage = {
  id: number;
  role: 'agent' | 'user';
  text: string;
  sources?: string[];
};

type AgentIntent = 'safety' | 'missions' | 'token' | 'wallet' | 'casino' | 'general';

const casinoConfig = loadCasinoConfig();

const starterPrompts = [
  { label: 'Is the House safe?', prompt: 'Is the casino safe right now?', intent: 'safety' as AgentIntent },
  { label: 'Find my next run', prompt: 'What can I do on Sui today?', intent: 'missions' as AgentIntent },
  { label: 'Explain $JASON', prompt: 'Explain the JASON token without hype.', intent: 'token' as AgentIntent },
];

const facts = {
  network: 'Sui Mainnet',
  token: '$JASON',
  curve: '30.5%',
  casinoFee: '2.5%',
  missionAccess: 'Open to everyone',
};

function detectIntent(input: string): AgentIntent {
  const value = input.toLowerCase();
  if (/safe|risk|audit|verify|house|contract|scam|trust/.test(value)) return 'safety';
  if (/mission|crew|run|today|do|join|reward/.test(value)) return 'missions';
  if (/token|jason|price|curve|buy|pump|market/.test(value)) return 'token';
  if (/wallet|address|hold|balance|connect|owner/.test(value)) return 'wallet';
  if (/casino|blackjack|dice|wheel|plinko|bet|game/.test(value)) return 'casino';
  return 'general';
}

function answerQuery(input: string, walletAddress?: string): { text: string; sources: string[] } {
  const intent = detectIntent(input);
  const walletLine = walletAddress
    ? `Your connected wallet is ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}. I only use its public address in this session.`
    : 'Connect a Sui wallet when you want a public-address read; I never ask for a seed phrase or private key.';

  if (intent === 'safety') {
    return {
      text: casinoConfig.enabled
        ? `The casino configuration is present for ${casinoConfig.network}. That is only the first check: the live House still has to pass object-type, network, pause-state, liquidity, and payout-reserve validation before a wager is enabled. The agent cannot place a bet or override a failed check.`
        : `The casino is not fully configured in this browser, so wagering must stay disabled. That is the correct safe state. A published package, House, RevenueConfig, and matching network are required before the UI can submit anything.`,
      sources: ['Local casino configuration', 'Published Move safety rules', 'Fail-closed wager policy'],
    };
  }

  if (intent === 'missions') {
    return {
      text: `Start with Mission Control. Community runs are open without a wallet, and a wallet is only needed when an eligible reward route is ready. My recommendation: complete one public run, save your proof, then connect a wallet to build a verifiable crew record. ${walletAddress ? 'You are already wallet-ready for the next step.' : ''}`,
      sources: ['Mission Control', 'Open community lane', 'Wallet-gated reward routing'],
    };
  }

  if (intent === 'token') {
    return {
      text: `The public snapshot reports ${facts.curve} curve progress and ${facts.network} as the network. I will not label a dev sale, bundled trading, locked supply, or future price from that alone. Treat those fields as unknown until an on-chain evidence read proves them. The useful move is to inspect the full token file, not chase a promise.`,
      sources: ['Public token snapshot', 'JASON token evidence readout', 'Sui public data boundary'],
    };
  }

  if (intent === 'wallet') {
    return {
      text: `${walletLine} A wallet connection proves control of a public address for the current session; it does not make a token safe, guarantee eligibility, or authorize a transfer. Review every transaction in your wallet before signing.`,
      sources: ['Sui wallet session', 'Wallet safety boundary', 'No-custody policy'],
    };
  }

  if (intent === 'casino') {
    return {
      text: `JASON Casino is designed around on-chain settlement: Sui randomness produces the outcome, the House reserves worst-case payout liquidity, and the protocol fee is fixed at ${facts.casinoFee}. Einstein can explain a game, but it will never choose a wager, promise a win, or sign a transaction for you.`,
      sources: ['Casino Move contract', 'Public House events', 'Responsible play boundary'],
    };
  }

  return {
    text: `I am Einstein Mode: a local Sui reasoning engine, not a hype bot. Ask me about safety, missions, $JASON, wallets, or the casino. I answer from the facts the app can show and label anything it cannot prove. ${walletAddress ? 'Your public wallet session is active.' : ''}`,
    sources: ['Einstein local ruleset', 'Sui-native product facts', 'Evidence-first response policy'],
  };
}

export default function EinsteinMode() {
  const connection = useWalletConnection();
  const account = connection.account;
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messageId, setMessageId] = useState(1);
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 0,
      role: 'agent',
      text: 'I am Einstein Mode: a local Sui reasoning engine built into JASON. I can explain the casino, inspect the trust boundaries, find your next mission, and separate public evidence from hype. Ask me anything.',
      sources: ['Local ruleset', 'Sui public facts', 'No-custody design'],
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
    const response = answerQuery(trimmed, account?.address);
    const nextId = messageId + 1;
    setMessageId(nextId + 1);
    setMessages((current) => [
      ...current,
      { id: nextId, role: 'user', text: trimmed },
      { id: nextId + 1, role: 'agent', text: response.text, sources: response.sources },
    ]);
    setInput('');
  };

  const usePrompt = (prompt: string) => {
    setInput(prompt);
    window.setTimeout(() => document.getElementById('einstein-input')?.focus(), 0);
  };

  return (
    <section id="einstein" className="einstein-mode border-y border-white/10" aria-labelledby="einstein-heading">
      <div className="einstein-mode-orbit einstein-mode-orbit-pink" aria-hidden="true" />
      <div className="einstein-mode-orbit einstein-mode-orbit-blue" aria-hidden="true" />
      <div className="section-wrap py-20 sm:py-28">
        <div className="einstein-mode-header">
          <div>
            <div className="flex items-center gap-3">
              <span className="einstein-mode-pulse"><BrainCircuit size={15} /></span>
              <span className="mono text-[10px] text-[#ddff3f]">JASON / LOCAL AGENT / EINSTEIN MODE</span>
            </div>
            <h2 id="einstein-heading" className="display mt-5 max-w-4xl text-7xl leading-[.78] text-[#f7f8ff] sm:text-9xl">
              ASK THE<br /><span className="text-[#ddff3f]">CHAIN.</span><br /><span className="text-[#67c7ff]">NOT THE HYPE.</span>
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#b4bdbe] sm:text-lg">
              A Sui-native reasoning engine that tells you what the app can prove, what it cannot, and what your next move should be. No custody. No autonomous bets. No external AI API.
            </p>
          </div>
          <div className="einstein-mode-manifesto">
            <span className="mono text-[9px] text-[#ff2dbd]">AGENT MANIFESTO</span>
            <p className="mt-4 text-xl leading-tight text-[#f7f8ff]">Evidence first.<br />Wallets stay yours.<br />The House stays accountable.</p>
            <div className="mt-6 flex items-center gap-2 text-[#ddff3f]"><ShieldCheck size={16} /><span className="mono text-[9px]">LOCAL / EXPLAINABLE / FAIL-CLOSED</span></div>
          </div>
        </div>

        <div className="einstein-mode-grid mt-12">
          <div className="einstein-mode-console">
            <div className="einstein-mode-console-top">
              <div className="flex items-center gap-3"><Radar size={17} className="text-[#67c7ff]" /><span className="mono text-[9px] text-[#f7f8ff]">EINSTEIN CONSOLE</span></div>
              <span className={`einstein-mode-status ${status.tone}`}><span />{status.label}</span>
            </div>
            <div className="einstein-mode-feed" aria-live="polite">
              {messages.map((message) => (
                <article key={message.id} className={`einstein-mode-message ${message.role}`}>
                  <div className="einstein-mode-message-meta">
                    {message.role === 'agent' ? <><Sparkles size={12} /> EINSTEIN</> : <>YOU / SESSION</>}
                  </div>
                  <p>{message.text}</p>
                  {message.sources && (
                    <div className="einstein-mode-sources">
                      {message.sources.map((source) => <span key={source}><Check size={11} />{source}</span>)}
                    </div>
                  )}
                </article>
              ))}
            </div>
            <form className="einstein-mode-input-row" onSubmit={submit}>
              <input id="einstein-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask Einstein about Sui, the House, or your next run…" aria-label="Ask Einstein a question" />
              <button type="submit" aria-label="Send question"><Send size={16} /></button>
            </form>
          </div>

          <aside className="einstein-mode-rail">
            <div className="einstein-mode-rail-card">
              <div className="flex items-center justify-between gap-3"><span className="mono text-[9px] text-[#67c7ff]">TRY A QUERY</span><Network size={15} className="text-[#67c7ff]" /></div>
              <div className="mt-4 grid gap-2">
                {starterPrompts.map((item) => <button type="button" key={item.intent} className="einstein-mode-prompt" onClick={() => usePrompt(item.prompt)}><span>{item.label}</span><ChevronRight size={14} /></button>)}
              </div>
            </div>
            <div className="einstein-mode-rail-card">
              <span className="mono text-[9px] text-[#ff2dbd]">SESSION SIGNALS</span>
              <div className="mt-4 grid gap-3">
                {[
                  [<LockKeyhole size={15} />, 'No private keys', 'Never requested'],
                  [<CircleAlert size={15} />, 'Casino gate', casinoConfig.enabled ? 'Config present / live read required' : 'Not configured / blocked'],
                  [<Sparkles size={15} />, 'Mission lane', facts.missionAccess],
                ].map(([icon, label, value]) => <div key={label as string} className="einstein-mode-signal"><span>{icon}</span><div><strong>{label}</strong><small>{value}</small></div></div>)}
              </div>
            </div>
            <div className={`einstein-mode-wallet ${account ? 'is-connected' : ''}`}>
              {account ? <><WalletCards size={18} /><div><span className="mono text-[9px] text-[#ddff3f]">PUBLIC WALLET SESSION</span><strong>{account.address.slice(0, 8)}…{account.address.slice(-6)}</strong></div></> : <><WalletCards size={18} /><div><span className="mono text-[9px] text-[#67c7ff]">OPTIONAL / READ ONLY</span><strong>Connect to personalize</strong></div><button type="button" onClick={() => setWalletPickerOpen(true)} className="einstein-mode-wallet-button">Connect</button></>}
              <ConnectModal open={walletPickerOpen && !account} />
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}