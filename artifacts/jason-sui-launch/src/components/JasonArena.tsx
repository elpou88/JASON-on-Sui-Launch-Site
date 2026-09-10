import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { Activity, ArchiveRestore, ArrowRight, BadgeCheck, BrainCircuit, Check, ChevronRight, CircleAlert, CircleHelp, ClipboardCheck, Clock3, Database, Gauge, KeyRound, LockKeyhole, Network, Plus, RefreshCw, RotateCcw, Save, Scale, Send, ShieldCheck, Sparkles, Target, WalletCards, X } from 'lucide-react';

type Agent = {
  id: string;
  name: string;
  ownerWallet: string;
  network: string;
  initialCapital: number;
  availableCapital: number;
  riskProfile: string;
  permissions: string[];
  strategy: string;
  stage: string;
  status: string;
  reputationScore: number;
  memoryCount: number;
  positionCount: number;
  createdAt: string;
  updatedAt: string;
  strategyVersion: number;
};

type AgentEvent = {
  id: string;
  type: string;
  stage: string;
  summary: string;
  details: string;
  scoreDelta: number;
  evidence: string;
  createdAt: string;
};

type Proposal = {
  id: string;
  kind: string;
  title: string;
  counterparty: string;
  amount: number;
  terms: string;
  riskLimit: number;
  status: string;
  createdAt: string;
};

type OnboardingForm = {
  name: string;
  network: string;
  initialCapital: string;
  riskProfile: string;
  permissions: string[];
  strategy: string;
};

type ProposalForm = {
  kind: string;
  title: string;
  counterparty: string;
  amount: string;
  terms: string;
  riskLimit: string;
};

type EventForm = {
  type: string;
  summary: string;
  details: string;
  evidence: string;
  scoreDelta: string;
};

const stages = [
  { label: 'Enter', caption: 'Identity & scope', icon: FingerprintIcon },
  { label: 'Compete', caption: 'Earn signal', icon: Target },
  { label: 'Negotiate', caption: 'Set terms', icon: Scale },
  { label: 'Trade', caption: 'Preview only', icon: ArrowRight },
  { label: 'Challenge', caption: 'Stress test', icon: CircleHelp },
  { label: 'Learn', caption: 'Save memory', icon: Database },
  { label: 'Evolve', caption: 'Version strategy', icon: RotateCcw },
];

const defaultOnboarding: OnboardingForm = {
  name: '',
  network: 'sui:testnet',
  initialCapital: '0',
  riskProfile: 'conservative',
  permissions: ['read_public_state', 'prepare_proposals'],
  strategy: 'Observe first. Require evidence before any recommendation. Keep every decision reversible.',
};

const defaultProposal: ProposalForm = {
  kind: 'allocation',
  title: '',
  counterparty: '',
  amount: '0',
  terms: '',
  riskLimit: '0',
};

const defaultEvent: EventForm = {
  type: 'observation',
  summary: '',
  details: '',
  evidence: '',
  scoreDelta: '0',
};

const permissionOptions = [
  ['read_public_state', 'Read public state'],
  ['prepare_proposals', 'Prepare proposals'],
  ['capture_memory', 'Capture memory'],
  ['suggest_strategy', 'Suggest strategy changes'],
] as const;

function FingerprintIcon({ size = 17 }: { size?: number }) {
  return <span className="arena-fingerprint" aria-hidden="true"><ShieldCheck size={size} /></span>;
}

function formatDate(value?: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function shortAddress(value: string) {
  if (!value) return 'Not associated';
  return value.length > 18 ? `${value.slice(0, 9)}…${value.slice(-6)}` : value;
}

function numberValue(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message || `Request failed with ${response.status}`);
  return body as T;
}

function readOffline<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeOffline(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Offline preview is best-effort; the server remains the source of truth.
  }
}

export default function JasonArena() {
  const connection = useWalletConnection();
  const wallet = connection.account?.address || '';
  const [connectOpen, setConnectOpen] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [activeAgentId, setActiveAgentId] = useState('');
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [onboarding, setOnboarding] = useState<OnboardingForm>(defaultOnboarding);
  const [proposalForm, setProposalForm] = useState<ProposalForm>(defaultProposal);
  const [eventForm, setEventForm] = useState<EventForm>(defaultEvent);
  const [strategyDraft, setStrategyDraft] = useState('');
  const [previousStrategy, setPreviousStrategy] = useState('');
  const [activePanel, setActivePanel] = useState<'passport' | 'evidence' | 'proposals'>('passport');
  const [showCreate, setShowCreate] = useState(false);
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [showMemoryForm, setShowMemoryForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');

  const activeAgent = useMemo(() => agents.find((agent) => agent.id === activeAgentId) || agents[0], [activeAgentId, agents]);

  const loadAgents = useCallback(async () => {
    if (!wallet) {
      setAgents([]);
      setActiveAgentId('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await requestJson<{ agents: Agent[] }>(`/api/agents?ownerWallet=${encodeURIComponent(wallet)}`);
      setAgents(result.agents || []);
      setActiveAgentId((current) => current || result.agents?.[0]?.id || '');
      setOffline(false);
    } catch (loadError) {
      const local = readOffline<Agent[]>(`jason-arena-agents-${wallet}`, []);
      setAgents(local);
      setActiveAgentId((current) => current || local[0]?.id || '');
      setOffline(true);
      setError(loadError instanceof Error ? loadError.message : 'The arena could not reach the agent registry.');
    } finally {
      setLoading(false);
    }
  }, [wallet]);

  const loadAgentData = useCallback(async (agentId: string) => {
    if (!agentId) {
      setEvents([]);
      setProposals([]);
      return;
    }
    try {
      const [eventResult, proposalResult] = await Promise.all([
        requestJson<{ events: AgentEvent[] }>(`/api/agents/${agentId}/events`),
        requestJson<{ proposals: Proposal[] }>(`/api/agents/${agentId}/proposals`),
      ]);
      setEvents(eventResult.events || []);
      setProposals(proposalResult.proposals || []);
      setOffline(false);
    } catch {
      setEvents(readOffline<AgentEvent[]>(`jason-arena-events-${agentId}`, []));
      setProposals(readOffline<Proposal[]>(`jason-arena-proposals-${agentId}`, []));
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    void loadAgentData(activeAgentId);
    setStrategyDraft(activeAgent?.strategy || '');
    setPreviousStrategy('');
  }, [activeAgentId, activeAgent?.strategy, loadAgentData]);

  const notify = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3600);
  };

  const createAgent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!wallet) {
      setConnectOpen(true);
      return;
    }
    if (!onboarding.name.trim() || !onboarding.strategy.trim()) return;
    setSaving(true);
    setError('');
    const payload = {
      name: onboarding.name.trim(),
      ownerWallet: wallet,
      network: onboarding.network,
      initialCapital: numberValue(onboarding.initialCapital),
      riskProfile: onboarding.riskProfile,
      permissions: onboarding.permissions,
      strategy: onboarding.strategy.trim(),
    };
    try {
      const result = await requestJson<{ agent: Agent }>('/api/agents', { method: 'POST', body: JSON.stringify(payload) });
      const next = result.agent;
      setAgents((current) => [...current, next]);
      setActiveAgentId(next.id);
      writeOffline(`jason-arena-agents-${wallet}`, [...agents, next]);
      setOnboarding(defaultOnboarding);
      setShowCreate(false);
      notify('Agent passport created. No funds were moved.');
    } catch (createError) {
      const localAgent: Agent = {
        ...payload,
        id: `offline-${Date.now()}`,
        availableCapital: payload.initialCapital,
        stage: 'Enter',
        status: 'draft',
        reputationScore: 0,
        memoryCount: 0,
        positionCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        strategyVersion: 1,
      };
      const next = [...agents, localAgent];
      setAgents(next);
      setActiveAgentId(localAgent.id);
      writeOffline(`jason-arena-agents-${wallet}`, next);
      setOffline(true);
      setShowCreate(false);
      notify(`Offline preview saved. ${createError instanceof Error ? createError.message : 'Registry unavailable.'}`);
    } finally {
      setSaving(false);
    }
  };

  const patchAgent = async (patch: Partial<Agent>, message: string) => {
    if (!activeAgent) return;
    setSaving(true);
    try {
      const result = await requestJson<{ agent: Agent }>(`/api/agents/${activeAgent.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setAgents((current) => current.map((agent) => agent.id === activeAgent.id ? result.agent : agent));
      notify(message);
    } catch {
      const next = { ...activeAgent, ...patch, updatedAt: new Date().toISOString() };
      setAgents((current) => current.map((agent) => agent.id === activeAgent.id ? next : agent));
      writeOffline(`jason-arena-agents-${wallet}`, agents.map((agent) => agent.id === activeAgent.id ? next : agent));
      setOffline(true);
      notify(`${message} Saved to offline preview.`);
    } finally {
      setSaving(false);
    }
  };

  const advanceStage = (stage: string) => {
    if (!activeAgent) return;
    void patchAgent({ stage, status: stage === 'Trade' ? 'review_required' : 'active' }, `${stage} lane opened. Review the evidence before continuing.`);
  };

  const saveEvent = async (event: FormEvent<HTMLFormElement>, type = eventForm.type) => {
    event.preventDefault();
    if (!activeAgent || !eventForm.summary.trim()) return;
    setSaving(true);
    const payload = {
      type,
      stage: activeAgent.stage,
      summary: eventForm.summary.trim(),
      details: eventForm.details.trim(),
      scoreDelta: numberValue(eventForm.scoreDelta),
      evidence: eventForm.evidence.trim(),
    };
    try {
      const result = await requestJson<{ event: AgentEvent }>(`/api/agents/${activeAgent.id}/events`, { method: 'POST', body: JSON.stringify(payload) });
      const next = [result.event, ...events];
      setEvents(next);
      writeOffline(`jason-arena-events-${activeAgent.id}`, next);
      if (type === 'MEMORY') setAgents((current) => current.map((agent) => agent.id === activeAgent.id ? { ...agent, memoryCount: agent.memoryCount + 1 } : agent));
      setEventForm(defaultEvent);
      setShowMemoryForm(false);
      notify(type === 'MEMORY' ? 'Memory saved explicitly to the agent record.' : 'Evidence event recorded.');
    } catch {
      const localEvent: AgentEvent = { ...payload, id: `offline-event-${Date.now()}`, createdAt: new Date().toISOString() };
      const next = [localEvent, ...events];
      setEvents(next);
      writeOffline(`jason-arena-events-${activeAgent.id}`, next);
      setOffline(true);
      setEventForm(defaultEvent);
      setShowMemoryForm(false);
      notify('Event saved to offline preview.');
    } finally {
      setSaving(false);
    }
  };

  const createProposal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeAgent || !proposalForm.title.trim()) return;
    setSaving(true);
    const payload = {
      kind: proposalForm.kind,
      title: proposalForm.title.trim(),
      counterparty: proposalForm.counterparty.trim(),
      amount: numberValue(proposalForm.amount),
      terms: proposalForm.terms.trim(),
      riskLimit: numberValue(proposalForm.riskLimit),
      status: 'pending_review',
    };
    try {
      const result = await requestJson<{ proposal: Proposal }>(`/api/agents/${activeAgent.id}/proposals`, { method: 'POST', body: JSON.stringify(payload) });
      const next = [result.proposal, ...proposals];
      setProposals(next);
      writeOffline(`jason-arena-proposals-${activeAgent.id}`, next);
      setProposalForm(defaultProposal);
      setShowProposalForm(false);
      notify('Proposal staged. Approval remains manual and non-custodial.');
    } catch {
      const localProposal: Proposal = { ...payload, id: `offline-proposal-${Date.now()}`, createdAt: new Date().toISOString() };
      const next = [localProposal, ...proposals];
      setProposals(next);
      writeOffline(`jason-arena-proposals-${activeAgent.id}`, next);
      setOffline(true);
      setProposalForm(defaultProposal);
      setShowProposalForm(false);
      notify('Proposal saved to offline preview. No transaction was signed.');
    } finally {
      setSaving(false);
    }
  };

  const setProposalStatus = async (proposal: Proposal, status: string) => {
    if (!activeAgent) return;
    try {
      const result = await requestJson<{ proposal: Proposal }>(`/api/agents/${activeAgent.id}/proposals/${proposal.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setProposals((current) => current.map((item) => item.id === proposal.id ? result.proposal : item));
      notify(status === 'approved' ? 'Approved for wallet review only. No funds moved.' : `Proposal marked ${status.replace('_', ' ')}.`);
    } catch {
      const next = proposals.map((item) => item.id === proposal.id ? { ...item, status } : item);
      setProposals(next);
      writeOffline(`jason-arena-proposals-${activeAgent.id}`, next);
      setOffline(true);
      notify('Proposal status saved to offline preview.');
    }
  };

  const saveStrategy = async () => {
    if (!activeAgent || !strategyDraft.trim() || strategyDraft.trim() === activeAgent.strategy) return;
    setPreviousStrategy(activeAgent.strategy);
    await patchAgent({ strategy: strategyDraft.trim(), strategyVersion: activeAgent.strategyVersion + 1 }, `Strategy evolved to version ${activeAgent.strategyVersion + 1}.`);
  };

  const rollbackStrategy = async () => {
    if (!activeAgent || !previousStrategy) return;
    setStrategyDraft(previousStrategy);
    await patchAgent({ strategy: previousStrategy, strategyVersion: activeAgent.strategyVersion + 1 }, `Strategy rolled back as version ${activeAgent.strategyVersion + 1}.`);
    setPreviousStrategy('');
  };

  const readiness = activeAgent ? [
    ['Identity linked', Boolean(activeAgent.ownerWallet)],
    ['Network selected', Boolean(activeAgent.network)],
    ['Capital declared', activeAgent.initialCapital >= 0],
    ['Risk boundary set', Boolean(activeAgent.riskProfile)],
    ['Permissions explicit', activeAgent.permissions?.length > 0],
    ['Strategy written', Boolean(activeAgent.strategy)],
  ] : [];
  const readinessCount = readiness.filter((item) => item[1]).length;

  if (!wallet) {
    return (
      <section className="arena-shell min-h-[100dvh]" aria-labelledby="arena-heading">
        <div className="section-wrap py-16 sm:py-24">
          <div className="arena-topline"><span className="arena-signal" /> JASON / ARENA / NO WALLET SESSION</div>
          <div className="arena-empty arena-no-wallet">
            <div className="arena-empty-mark"><LockKeyhole size={28} /></div>
            <span className="arena-kicker">BOUNDARY CHECK / 00</span>
            <h1 id="arena-heading">Bring a wallet.<br /><em>Keep the keys.</em></h1>
            <p>JASON Arena associates an agent passport with a public Sui address. It never requests custody, a seed phrase, or an autonomous signature.</p>
            <button type="button" className="arena-button arena-button-primary" data-testid="button-connect-arena-wallet" onClick={() => setConnectOpen(true)}><WalletCards size={16} /> Connect public wallet</button>
            <ConnectModal open={connectOpen} />
            <div className="arena-boundary-note"><ShieldCheck size={15} /><span>Read-only until you choose to review a proposal in your own wallet.</span></div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="arena-shell min-h-[100dvh]" aria-labelledby="arena-heading">
      <div className="arena-grid-glow" aria-hidden="true" />
      <div className="section-wrap py-8 sm:py-12">
        <header className="arena-header">
          <div>
            <div className="arena-topline"><span className="arena-signal" /> JASON / ARENA / HUMAN-CONTROLLED AGENT COCKPIT <span className="arena-live">LIVE READ</span></div>
            <h1 id="arena-heading">Trust is a<br /><em>traceable</em> action.</h1>
            <p className="arena-lede">A dense operating room for Sui-native agents. Make identity, permissions, evidence, and reversibility visible before a decision gets near a wallet.</p>
          </div>
          <div className="arena-header-aside">
            <div className="arena-connection"><span className="arena-connection-dot" /><span className="mono">PUBLIC WALLET</span><strong data-testid="text-arena-wallet">{shortAddress(wallet)}</strong></div>
            <div className="arena-boundary-note"><ShieldCheck size={15} /><span>No signing. No custody. No hidden autonomy.</span></div>
          </div>
        </header>

        {error && <div className="arena-alert" role="alert" data-testid="status-arena-error"><CircleAlert size={16} /><span>{error}</span><button type="button" data-testid="button-dismiss-arena-error" onClick={() => setError('')}><X size={15} /></button></div>}
        {notice && <div className="arena-notice" role="status" data-testid="status-arena-notice"><Check size={15} />{notice}</div>}
        {offline && <div className="arena-offline"><ArchiveRestore size={14} /> OFFLINE PREVIEW / LOCAL STORAGE MAY BE STALE <button type="button" data-testid="button-retry-arena" onClick={() => void loadAgents()}><RefreshCw size={13} /> Retry registry</button></div>}

        <div className="arena-command-bar">
          <div className="arena-command-copy"><span className="arena-kicker">OPERATING MODE</span><strong>{activeAgent ? activeAgent.name : 'No passport loaded'}</strong><small>{activeAgent ? `${activeAgent.stage} lane / ${activeAgent.status}` : 'Create an agent passport to enter the arena.'}</small></div>
          <div className="arena-command-actions">
            {agents.length > 0 && <label className="arena-select-label"><span className="sr-only">Select agent</span><select data-testid="select-arena-agent" value={activeAgentId} onChange={(event) => setActiveAgentId(event.target.value)}>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}
            <button type="button" className="arena-button arena-button-primary" data-testid="button-new-agent" onClick={() => setShowCreate(true)}><Plus size={15} /> New passport</button>
          </div>
        </div>

        {loading ? (
          <div className="arena-skeleton-grid" aria-label="Loading arena">
            <div className="arena-skeleton arena-skeleton-tall" /><div className="arena-skeleton" /><div className="arena-skeleton" />
          </div>
        ) : !activeAgent ? (
          <div className="arena-empty" data-testid="status-arena-empty">
            <div className="arena-empty-mark"><FingerprintIcon size={28} /></div>
            <span className="arena-kicker">ENTER / 01</span>
            <h2>No agent in the room.</h2>
            <p>Create a passport that states who this agent is, what it can read, and what it can never do.</p>
            <button type="button" className="arena-button arena-button-primary" data-testid="button-start-onboarding" onClick={() => setShowCreate(true)}><Plus size={15} /> Start onboarding</button>
          </div>
        ) : (
          <>
            <div className="arena-stage-strip" role="tablist" aria-label="Agent lifecycle">
              {stages.map((stage, index) => {
                const StageIcon = stage.icon;
                const active = activeAgent.stage === stage.label;
                return <button type="button" role="tab" aria-selected={active} className={`arena-stage ${active ? 'is-active' : ''}`} key={stage.label} data-testid={`button-arena-stage-${stage.label.toLowerCase()}`} onClick={() => advanceStage(stage.label)}><span className="arena-stage-number">0{index + 1}</span><StageIcon size={15} /><strong>{stage.label}</strong><small>{stage.caption}</small></button>;
              })}
            </div>

            <div className="arena-layout">
              <aside className="arena-sidebar">
                <div className="arena-panel arena-passport-card">
                  <div className="arena-panel-head"><span className="arena-kicker">AGENT PASSPORT</span><BadgeCheck size={17} className="arena-accent-lime" /></div>
                  <div className="arena-avatar"><BrainCircuit size={26} /></div>
                  <h2 data-testid="text-agent-name">{activeAgent.name}</h2>
                  <div className="arena-status-row"><span className="arena-status-dot" /> {activeAgent.status.replace('_', ' ').toUpperCase()} <span className="arena-divider" /> V{activeAgent.strategyVersion}</div>
                  <div className="arena-fingerprint-line"><span>OWNER</span><strong data-testid="text-agent-owner">{shortAddress(activeAgent.ownerWallet)}</strong></div>
                  <div className="arena-fingerprint-line"><span>NETWORK</span><strong>{activeAgent.network}</strong></div>
                  <div className="arena-permission-chips">{activeAgent.permissions.map((permission) => <span key={permission}>{permission.replaceAll('_', ' ')}</span>)}</div>
                </div>
                <div className="arena-panel arena-readiness">
                  <div className="arena-panel-head"><span className="arena-kicker">READINESS / {readinessCount} OF {readiness.length}</span><ClipboardCheck size={16} /></div>
                  <div className="arena-progress"><span style={{ width: `${(readinessCount / Math.max(readiness.length, 1)) * 100}%` }} /></div>
                  {readiness.map(([label, complete]) => <div className="arena-check-row" key={String(label)}><span className={complete ? 'is-complete' : ''}>{complete ? <Check size={12} /> : <span />}</span>{label}</div>)}
                </div>
                <div className="arena-panel arena-warning-card"><div className="arena-panel-head"><span className="arena-kicker">SAFETY BOUNDARY</span><ShieldCheck size={16} /></div><strong>Approval is not execution.</strong><p>Every proposal stops at a human review. Arena has no signing path and cannot move funds.</p></div>
              </aside>

              <main className="arena-main">
                <div className="arena-tabs" role="tablist" aria-label="Agent records">
                  {([
                    ['passport', 'Passport', FingerprintIcon],
                    ['evidence', 'Evidence log', Activity],
                    ['proposals', `Proposals ${proposals.length ? `(${proposals.length})` : ''}`, Send],
                  ] as const).map(([value, label, Icon]) => <button type="button" role="tab" aria-selected={activePanel === value} className={activePanel === value ? 'is-active' : ''} key={String(value)} data-testid={`button-arena-panel-${value}`} onClick={() => setActivePanel(value as typeof activePanel)}><Icon size={15} /> {label}</button>)}
                </div>

                {activePanel === 'passport' && <div className="arena-content-grid">
                  <section className="arena-panel arena-capital-panel">
                    <div className="arena-panel-head"><span className="arena-kicker">CAPITAL / READ-ONLY</span><WalletCards size={16} /></div>
                    <div className="arena-capital-grid"><div><small>AVAILABLE</small><strong data-testid="text-available-capital">{activeAgent.availableCapital.toLocaleString()} <em>SUI</em></strong></div><div><small>DECLARED BASE</small><strong>{activeAgent.initialCapital.toLocaleString()} <em>SUI</em></strong></div><div><small>RISK PROFILE</small><strong className="arena-risk">{activeAgent.riskProfile}</strong></div></div>
                    <div className="arena-capital-foot"><span><LockKeyhole size={14} /> Funds remain in your wallet</span><span><Gauge size={14} /> Limit {activeAgent.riskProfile}</span></div>
                  </section>
                  <section className="arena-panel arena-strategy-panel">
                    <div className="arena-panel-head"><span className="arena-kicker">STRATEGY / VERSION {activeAgent.strategyVersion}</span><Sparkles size={16} /></div>
                    <textarea data-testid="input-arena-strategy" value={strategyDraft} onChange={(event) => setStrategyDraft(event.target.value)} aria-label="Strategy draft" />
                    <div className="arena-form-actions"><button type="button" className="arena-button arena-button-primary" data-testid="button-save-strategy" disabled={saving || strategyDraft.trim() === activeAgent.strategy} onClick={() => void saveStrategy()}><Save size={14} /> Save evolution</button>{previousStrategy && <button type="button" className="arena-button arena-button-quiet" data-testid="button-rollback-strategy" onClick={() => void rollbackStrategy()}><RotateCcw size={14} /> Roll back</button>}</div>
                    <p className="arena-help"><CircleHelp size={13} /> Changing policy creates a new version. Rollback creates another traceable version; it never rewrites history.</p>
                  </section>
                  <section className="arena-panel arena-metrics-panel">
                    <div className="arena-panel-head"><span className="arena-kicker">MEMORY / POSITIONS / REPUTATION</span><Database size={16} /></div>
                    <div className="arena-metric-row"><strong>{activeAgent.memoryCount}</strong><span>memories saved</span><button type="button" data-testid="button-capture-memory" onClick={() => setShowMemoryForm(true)}>Capture <ArrowRight size={13} /></button></div>
                    <div className="arena-metric-row"><strong>{activeAgent.positionCount}</strong><span>positions observed</span><span className="arena-muted">read-only</span></div>
                    <div className="arena-metric-row"><strong>{activeAgent.reputationScore > 0 ? `+${activeAgent.reputationScore}` : '—'}</strong><span>reputation score</span><span className="arena-muted">evidence-based</span></div>
                  </section>
                  <section className="arena-panel arena-lifecycle-panel">
                    <div className="arena-panel-head"><span className="arena-kicker">CURRENT LANE / {activeAgent.stage.toUpperCase()}</span><Clock3 size={16} /></div>
                    <h3>{activeAgent.stage === 'Trade' ? 'Preview the move. Do not make it.' : `${activeAgent.stage} with intent.`}</h3>
                    <p>{stages.find((stage) => stage.label === activeAgent.stage)?.caption}. The next useful action is explicit, inspectable, and reversible.</p>
                    <div className="arena-lifecycle-actions"><button type="button" className="arena-button arena-button-outline" data-testid="button-open-proposal-form" onClick={() => setShowProposalForm(true)}><Send size={14} /> Stage proposal</button><button type="button" className="arena-button arena-button-quiet" data-testid="button-open-memory-form" onClick={() => setShowMemoryForm(true)}><Database size={14} /> Save memory</button></div>
                  </section>
                </div>}

                {activePanel === 'evidence' && <section className="arena-panel arena-evidence-panel">
                  <div className="arena-panel-head"><div><span className="arena-kicker">EVIDENCE LOG / IMMUTABLE TRACE</span><h3>What did the agent actually learn?</h3></div><button type="button" className="arena-button arena-button-outline" data-testid="button-new-evidence" onClick={() => setShowMemoryForm(true)}><Plus size={14} /> Add record</button></div>
                  {events.length === 0 ? <div className="arena-inline-empty"><Database size={20} /><strong>No evidence recorded.</strong><p>Observations do not become memory until you explicitly save them with a source.</p><button type="button" className="arena-button arena-button-quiet" data-testid="button-empty-capture-memory" onClick={() => setShowMemoryForm(true)}>Capture first memory</button></div> : <div className="arena-event-list">{events.map((item) => <article className="arena-event" key={item.id} data-testid={`card-arena-event-${item.id}`}><div className="arena-event-marker"><Activity size={14} /></div><div><div className="arena-event-meta"><span>{item.type}</span><span>{item.stage}</span><time>{formatDate(item.createdAt)}</time></div><h4>{item.summary}</h4><p>{item.details}</p>{item.evidence && <div className="arena-evidence-quote"><Check size={13} /> {item.evidence}</div>}</div><strong className={item.scoreDelta >= 0 ? 'arena-score-positive' : 'arena-score-negative'}>{item.scoreDelta > 0 ? '+' : ''}{item.scoreDelta}</strong></article>)}</div>}
                </section>}

                {activePanel === 'proposals' && <section className="arena-panel arena-proposals-panel">
                  <div className="arena-panel-head"><div><span className="arena-kicker">PROPOSAL QUEUE / HUMAN APPROVAL</span><h3>Nothing here can sign.</h3></div><button type="button" className="arena-button arena-button-primary" data-testid="button-new-proposal" onClick={() => setShowProposalForm(true)}><Plus size={14} /> New proposal</button></div>
                  <div className="arena-proposal-rule"><ShieldCheck size={15} /><span>Approve means “ready for my wallet review.” It does not authorize a transaction, move capital, or bypass your wallet.</span></div>
                  {proposals.length === 0 ? <div className="arena-inline-empty"><Send size={20} /><strong>No proposals staged.</strong><p>Use a proposal to make a decision legible before it gets anywhere near a signature.</p></div> : <div className="arena-proposal-list">{proposals.map((proposal) => <article className="arena-proposal" key={proposal.id} data-testid={`card-arena-proposal-${proposal.id}`}><div className="arena-proposal-top"><span className="arena-kicker">{proposal.kind}</span><span className={`arena-proposal-status status-${proposal.status}`}>{proposal.status.replace('_', ' ')}</span></div><h4>{proposal.title}</h4><div className="arena-proposal-facts"><span><small>COUNTERPARTY</small>{proposal.counterparty || 'Not specified'}</span><span><small>AMOUNT</small>{proposal.amount.toLocaleString()} SUI</span><span><small>RISK LIMIT</small>{proposal.riskLimit.toLocaleString()} SUI</span></div><p>{proposal.terms || 'No terms supplied.'}</p><div className="arena-proposal-actions">{proposal.status === 'pending_review' && <><button type="button" className="arena-button arena-button-primary" data-testid={`button-approve-proposal-${proposal.id}`} onClick={() => void setProposalStatus(proposal, 'approved')}><Check size={14} /> Mark approved</button><button type="button" className="arena-button arena-button-quiet" data-testid={`button-reject-proposal-${proposal.id}`} onClick={() => void setProposalStatus(proposal, 'rejected')}><X size={14} /> Reject</button></>}{proposal.status === 'approved' && <button type="button" className="arena-button arena-button-outline" data-testid={`button-revoke-proposal-${proposal.id}`} onClick={() => void setProposalStatus(proposal, 'revoked')}><RotateCcw size={14} /> Revoke approval</button>}</div></article>)}</div>}
                </section>}
              </main>
            </div>
          </>
        )}
      </div>

      {showCreate && <div className="arena-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setShowCreate(false); }}><div className="arena-modal" role="dialog" aria-modal="true" aria-labelledby="arena-create-title"><div className="arena-modal-head"><div><span className="arena-kicker">ENTER / CREATE PASSPORT</span><h2 id="arena-create-title">Name the operator.</h2></div><button type="button" className="arena-icon-button" data-testid="button-close-create-agent" onClick={() => setShowCreate(false)}><X size={17} /></button></div><form onSubmit={createAgent} className="arena-form"><label><span>Agent name</span><input data-testid="input-agent-name" value={onboarding.name} onChange={(event) => setOnboarding({ ...onboarding, name: event.target.value })} placeholder="e.g. Northstar-01" required /></label><div className="arena-form-two"><label><span>Network</span><select data-testid="select-agent-network" value={onboarding.network} onChange={(event) => setOnboarding({ ...onboarding, network: event.target.value })}><option value="sui:testnet">Sui testnet</option><option value="sui:mainnet">Sui mainnet</option><option value="sui:devnet">Sui devnet</option></select></label><label><span>Initial capital / SUI</span><input data-testid="input-agent-capital" type="number" min="0" step="0.01" value={onboarding.initialCapital} onChange={(event) => setOnboarding({ ...onboarding, initialCapital: event.target.value })} /></label></div><label><span>Risk profile</span><select data-testid="select-agent-risk" value={onboarding.riskProfile} onChange={(event) => setOnboarding({ ...onboarding, riskProfile: event.target.value })}><option value="conservative">Conservative / fail closed</option><option value="balanced">Balanced / bounded</option><option value="experimental">Experimental / challenge required</option></select></label><fieldset><legend>Permissions / explicit scope</legend>{permissionOptions.map(([value, label]) => <label className="arena-checkbox" key={value}><input type="checkbox" data-testid={`checkbox-permission-${value}`} checked={onboarding.permissions.includes(value)} onChange={(event) => setOnboarding({ ...onboarding, permissions: event.target.checked ? [...onboarding.permissions, value] : onboarding.permissions.filter((item) => item !== value) })} /><span>{eventChecked(onboarding.permissions, value) ? <Check size={12} /> : null}</span>{label}</label>)}</fieldset><label><span>Strategy / operating policy</span><textarea data-testid="input-agent-strategy" value={onboarding.strategy} onChange={(event) => setOnboarding({ ...onboarding, strategy: event.target.value })} required /></label><div className="arena-owner-lock"><WalletCards size={15} /><span><small>OWNER WALLET ASSOCIATION</small><strong>{shortAddress(wallet)}</strong></span><BadgeCheck size={15} /></div><div className="arena-form-actions"><button type="button" className="arena-button arena-button-quiet" data-testid="button-cancel-create-agent" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="arena-button arena-button-primary" data-testid="button-create-agent" disabled={saving}><Plus size={14} /> {saving ? 'Writing passport…' : 'Create passport'}</button></div></form></div></div>}

      {showProposalForm && activeAgent && <div className="arena-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setShowProposalForm(false); }}><div className="arena-modal" role="dialog" aria-modal="true" aria-labelledby="arena-proposal-title"><div className="arena-modal-head"><div><span className="arena-kicker">NEGOTIATE / STAGE ONLY</span><h2 id="arena-proposal-title">Make the terms legible.</h2></div><button type="button" className="arena-icon-button" data-testid="button-close-proposal" onClick={() => setShowProposalForm(false)}><X size={17} /></button></div><form onSubmit={createProposal} className="arena-form"><div className="arena-form-two"><label><span>Kind</span><select data-testid="select-proposal-kind" value={proposalForm.kind} onChange={(event) => setProposalForm({ ...proposalForm, kind: event.target.value })}><option value="allocation">Allocation</option><option value="swap">Swap</option><option value="partnership">Partnership</option><option value="mission">Mission</option></select></label><label><span>Amount / SUI</span><input data-testid="input-proposal-amount" type="number" min="0" step="0.01" value={proposalForm.amount} onChange={(event) => setProposalForm({ ...proposalForm, amount: event.target.value })} /></label></div><label><span>Title</span><input data-testid="input-proposal-title" value={proposalForm.title} onChange={(event) => setProposalForm({ ...proposalForm, title: event.target.value })} placeholder="What is being proposed?" required /></label><label><span>Counterparty</span><input data-testid="input-proposal-counterparty" value={proposalForm.counterparty} onChange={(event) => setProposalForm({ ...proposalForm, counterparty: event.target.value })} placeholder="Address, protocol, or named party" /></label><div className="arena-form-two"><label><span>Risk limit / SUI</span><input data-testid="input-proposal-risk" type="number" min="0" step="0.01" value={proposalForm.riskLimit} onChange={(event) => setProposalForm({ ...proposalForm, riskLimit: event.target.value })} /></label><label><span>Initial status</span><input value="Pending review" readOnly /></label></div><label><span>Terms and evidence request</span><textarea data-testid="input-proposal-terms" value={proposalForm.terms} onChange={(event) => setProposalForm({ ...proposalForm, terms: event.target.value })} placeholder="State what must be true before a human reviews this." /></label><div className="arena-proposal-rule"><ShieldCheck size={15} /> This creates a record only. No PTB, signature, or fund movement is created.</div><div className="arena-form-actions"><button type="button" className="arena-button arena-button-quiet" data-testid="button-cancel-proposal" onClick={() => setShowProposalForm(false)}>Cancel</button><button type="submit" className="arena-button arena-button-primary" data-testid="button-stage-proposal" disabled={saving}><Send size={14} /> Stage proposal</button></div></form></div></div>}

      {showMemoryForm && activeAgent && <div className="arena-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setShowMemoryForm(false); }}><div className="arena-modal" role="dialog" aria-modal="true" aria-labelledby="arena-memory-title"><div className="arena-modal-head"><div><span className="arena-kicker">LEARN / EXPLICIT SAVE</span><h2 id="arena-memory-title">Keep the receipt.</h2></div><button type="button" className="arena-icon-button" data-testid="button-close-memory" onClick={() => setShowMemoryForm(false)}><X size={17} /></button></div><form onSubmit={(event) => void saveEvent(event, 'MEMORY')} className="arena-form"><label><span>Memory headline</span><input data-testid="input-memory-summary" value={eventForm.summary} onChange={(event) => setEventForm({ ...eventForm, summary: event.target.value })} placeholder="What changed your understanding?" required /></label><label><span>Details</span><textarea data-testid="input-memory-details" value={eventForm.details} onChange={(event) => setEventForm({ ...eventForm, details: event.target.value })} placeholder="Record the observation, not a conclusion." /></label><label><span>Evidence reference</span><input data-testid="input-memory-evidence" value={eventForm.evidence} onChange={(event) => setEventForm({ ...eventForm, evidence: event.target.value })} placeholder="Transaction digest, URL, object ID, or human note" /></label><div className="arena-form-two"><label><span>Reputation delta</span><input data-testid="input-memory-score" type="number" step="1" value={eventForm.scoreDelta} onChange={(event) => setEventForm({ ...eventForm, scoreDelta: event.target.value })} /></label><label><span>Stage</span><input value={activeAgent.stage} readOnly /></label></div><div className="arena-proposal-rule"><Database size={15} /> Memory is saved only when you press the button. JASON does not silently train on this record.</div><div className="arena-form-actions"><button type="button" className="arena-button arena-button-quiet" data-testid="button-cancel-memory" onClick={() => setShowMemoryForm(false)}>Cancel</button><button type="submit" className="arena-button arena-button-primary" data-testid="button-save-memory" disabled={saving}><Save size={14} /> Save memory</button></div></form></div></div>}
    </section>
  );
}

function eventChecked(values: string[], value: string) {
  return values.includes(value);
}