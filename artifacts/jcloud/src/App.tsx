import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useHealthCheck, getHealthCheckQueryKey } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  Activity, AlertCircle, ArrowRight, Blocks, Boxes, Check, ChevronDown, CircleHelp,
  Cloud, Code2, Globe2, Layers3, Menu, Plus, Radio, RefreshCw, Server, Settings2,
  ShieldCheck, X,
} from 'lucide-react';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import NotFound from '@/pages/not-found';

type Workspace = { id: string; name: string };
type Project = { id: string; workspaceId: string; name: string; createdAt: string };
type Service = { id: string; projectId: string; name: string; repositoryUrl: string; environment: string };
type Deployment = { id: string; serviceId: string; commit: string; status: string; createdAt: string };
type Domain = { id: string; serviceId: string; hostname: string; verificationStatus: string; tlsStatus: string };
type Cluster = { id: string; provider: string; region: string; connectionStatus: string; nodeCount: number };
type SuiConnection = { id: string; network: string; rpcEndpoint: string; graphqlEndpoint: string; packageId: string; status: string };
type LocalData = {
  workspace: Workspace;
  projects: Project[];
  services: Service[];
  domains: Domain[];
  clusters: Cluster[];
  sui: SuiConnection | null;
};

const STORAGE_KEY = 'jcloud-browser-drafts-v1';
const nowIso = () => new Date().toISOString();
const newId = () => globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const initialData: LocalData = {
  workspace: { id: 'workspace-local', name: 'JCloud workspace' },
  projects: [], services: [], domains: [], clusters: [], sui: null,
};

function readSaved(): LocalData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialData;
    const value = JSON.parse(raw) as Partial<LocalData>;
    return {
      ...initialData,
      ...value,
      workspace: { ...initialData.workspace, ...value.workspace },
      projects: Array.isArray(value.projects) ? value.projects : [],
      services: Array.isArray(value.services) ? value.services : [],
      domains: Array.isArray(value.domains) ? value.domains : [],
      clusters: Array.isArray(value.clusters) ? value.clusters : [],
      // Endpoint URLs can contain embedded provider credentials. Never restore
      // or persist them from browser storage.
      sui: value.sui
        ? { ...value.sui, rpcEndpoint: '', graphqlEndpoint: '' }
        : null,
    };
  } catch {
    return initialData;
  }
}

const queryClient = new QueryClient();
const navItems = [
  { href: '/', label: 'Overview', icon: Activity },
  { href: '/projects', label: 'Projects', icon: Layers3 },
  { href: '/clusters', label: 'Clusters', icon: Boxes },
  { href: '/domains', label: 'Domains', icon: Globe2 },
  { href: '/sui', label: 'Sui', icon: Blocks },
];
const pageMeta: Record<string, { title: string; hint: string }> = {
  '/': { title: 'Overview', hint: 'Control plane status and your next setup steps' },
  '/projects': { title: 'Projects', hint: 'Shape a project and its services before connecting a runtime.' },
  '/clusters': { title: 'Clusters', hint: 'Configure the Kubernetes target JCloud will use when cluster integrations are available.' },
  '/domains': { title: 'Domains', hint: 'Prepare hostnames for services. Verification and TLS are not active yet.' },
  '/sui': { title: 'Sui connectivity', hint: 'Set a network endpoint and reference Move packages for Sui-connected services.' },
  '/settings': { title: 'Workspace settings', hint: 'Set a workspace name and review the current control-plane boundaries.' },
};

function Shell({ children, path, workspace, onWorkspaceClick }: {
  children: ReactNode; path: string; workspace: Workspace; onWorkspaceClick: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const meta = pageMeta[path] ?? pageMeta['/'];
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey() } });
  const healthStatus = health.data?.status;
  const healthy = healthStatus?.toLowerCase() === 'ok' || healthStatus?.toLowerCase() === 'healthy';
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'mobile-open' : ''}`}>
        <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark"><Cloud size={17} strokeWidth={2.4} /></span>
          <span><span className="brand-name">JCloud</span><span className="brand-tag">control plane · early access</span></span>
        </Link>
        <button className="workspace-switch" onClick={onWorkspaceClick} title="Edit workspace name in settings">
          <span className="workspace-glyph">{workspace.name.slice(0, 1).toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <span className="workspace-caption">WORKSPACE</span>
            <span className="workspace-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{workspace.name}</span>
          </span>
          <ChevronDown size={14} color="#83999b" />
        </button>
        <div className="nav-label">CONTROL PLANE</div>
        <nav className="nav-list" aria-label="Primary navigation">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`nav-link ${path === href ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
              <Icon size={15} strokeWidth={1.8} /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <div className="sidebar-note-title">Foundation mode</div>
            <p>Draft your architecture now. Connectors and runtime actions are not available yet.</p>
          </div>
          <Link href="/settings" className={`nav-link settings-link ${path === '/settings' ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
            <Settings2 size={15} strokeWidth={1.8} /><span>Settings</span>
          </Link>
        </div>
      </aside>
      {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <div className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>
            {menuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <div className="crumb"><span>JCloud</span><ArrowRight size={12} /><strong>{meta.title}</strong></div>
          <div className="topbar-right">
            <div className="api-health" title="This checks the JCloud API only, not cloud infrastructure">
              <span className={`health-dot ${healthy ? 'ok' : ''}`} />
              <span>{health.isLoading ? 'API checking' : health.isError ? 'API unavailable' : `API ${healthStatus ?? 'unknown'}`}</span>
            </div>
            <span className="avatar" aria-label="Workspace user">JC</span>
          </div>
        </header>
        <main className="content animate-in" key={path}>{children}</main>
      </div>
    </div>
  );
}

function PageHead({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-head"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div>{action && <div className="page-actions">{action}</div>}</div>;
}
function Panel({ title, description, action, children, className = '' }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-head"><div><div className="panel-title">{title}</div>{description && <div className="panel-description">{description}</div>}</div>{action}</div><div className="panel-body">{children}</div></section>;
}
function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warning' | 'ready' }) {
  return <span className={`pill pill-${tone}`}><span className="pill-dot" />{children}</span>;
}
function Callout({ children, tone = 'normal' }: { children: ReactNode; tone?: 'normal' | 'warning' }) {
  return <div className={`callout ${tone === 'warning' ? 'warning' : ''}`}><CircleHelp size={14} />{children}</div>;
}
function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Layers3; title: string; text: string; action?: ReactNode }) {
  return <div className="empty"><div className="empty-mark"><Icon size={17} /></div><div className="empty-title">{title}</div><p>{text}</p>{action}</div>;
}
function Field({ label, hint, className = '', children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return <div className={`field ${className}`}><label>{label}{hint && <span className="field-hint">{hint}</span>}</label>{children}</div>;
}
function DraftBanner() { return <div className="draft-banner"><AlertCircle size={14} />Browser-only draft · saved on this device, not synced to JCloud or any provider.</div>; }
function useToast() {
  const [message, setMessage] = useState('');
  const notify = (text: string) => { setMessage(text); window.setTimeout(() => setMessage(''), 2800); };
  return { message, notify, node: message ? <div className="toast-local" role="status">{message}</div> : null };
}
function validUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && !url.username
      && !url.password
      && !url.search
      && !url.hash;
  } catch {
    return false;
  }
}
function validHostname(value: string) {
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/i.test(value);
}

function Overview({ data, go }: { data: LocalData; go: (path: string) => void }) {
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey() } });
  const isApiUp = health.data?.status?.toLowerCase() === 'ok' || health.data?.status?.toLowerCase() === 'healthy';
  const items = [
    { name: 'Project space', detail: data.projects.length ? `${data.projects.length} browser-only project draft${data.projects.length === 1 ? '' : 's'}` : 'No projects drafted yet', icon: Layers3, state: data.projects.length ? 'Drafts saved locally' : 'Not configured', tone: data.projects.length ? 'ready' : 'neutral', path: '/projects' },
    { name: 'Kubernetes target', detail: data.clusters.length ? `${data.clusters.length} target draft${data.clusters.length === 1 ? '' : 's'}` : 'DigitalOcean Kubernetes selected · no cluster connected', icon: Boxes, state: 'Not connected', tone: 'warning', path: '/clusters' },
    { name: 'Domains & TLS', detail: data.domains.length ? `${data.domains.length} hostname draft${data.domains.length === 1 ? '' : 's'}` : 'DNS zone and certificates not connected', icon: Globe2, state: 'Not connected', tone: 'warning', path: '/domains' },
    { name: 'Sui connection', detail: data.sui ? `${data.sui.network} settings saved in this browser` : 'No network endpoint configured', icon: Blocks, state: data.sui ? 'Draft only' : 'Not configured', tone: data.sui ? 'ready' : 'neutral', path: '/sui' },
  ];
  return <>
    <PageHead eyebrow="Control plane / 01" title="Overview" subtitle="A grounded view of what is configured, what is only a draft, and what still needs a real connector." />
    <section className="overview-hero">
      <div className="hero-copy">
        <div className="hero-kicker"><span /> First control-plane foundation</div>
        <div className="hero-title">Your infrastructure map starts here.</div>
        <p className="hero-text">JCloud is ready to hold your architecture drafts. Before anything can deploy, connect a DigitalOcean Kubernetes cluster and wire up the workspace integrations.</p>
      </div>
      <div className="hero-side"><small>Deployment capability</small><strong>Unavailable · no runtime</strong><Link className="button" href="/clusters">Review cluster setup <ArrowRight size={13} /></Link></div>
    </section>
    <div className="overview-grid">
      <Panel title="Setup status" description="Draft state is local. No provider resources or activity are being reported." action={<span className="mono">4 AREAS</span>}>
        <div className="status-list">
          {items.map(({ name, detail, icon: Icon, state, tone, path }) => <button className="status-row status-button" key={name} onClick={() => go(path)}>
            <span className="status-icon"><Icon size={15} /></span><span className="status-content"><span className="status-name">{name}</span><span className="status-detail">{detail}</span></span><Badge tone={tone as 'neutral' | 'warning' | 'ready'}>{state}</Badge><ArrowRight className="status-arrow" size={13} />
          </button>)}
        </div>
        <div className={`health-detail ${health.isError ? 'error' : ''}`}>
          {health.isLoading ? 'Checking the JCloud API health endpoint…' : health.isError ? 'JCloud API health check failed. This says nothing about any cloud provider or runtime.' : `JCloud API health endpoint: ${health.data?.status ?? 'no status returned'}. API health is separate from infrastructure health.`}
          {health.isError && <button className="inline-retry" onClick={() => void health.refetch()}><RefreshCw size={11} /> Retry</button>}
        </div>
      </Panel>
      <Panel title="Suggested setup path" description="Get the control plane ready without triggering infrastructure actions.">
        <div className="steps">
          {[
            { label: 'Draft your first project', note: 'Name a project and its service boundaries.', path: '/projects' },
            { label: 'Choose the Kubernetes target', note: 'DOKS is selected; connection is not available.', path: '/clusters' },
            { label: 'Reserve hostnames', note: 'Record the domain and service it will belong to.', path: '/domains' },
            { label: 'Add Sui endpoints', note: 'Configure network URLs and optional package references.', path: '/sui' },
          ].map((step, index) => <div className="step" key={step.path}><span className="step-number">0{index + 1}</span><span><span className="step-name">{step.label}</span><span className="step-note">{step.note}</span></span><button className="step-link" onClick={() => go(step.path)}>Open <ArrowRight size={12} /></button></div>)}
        </div>
      </Panel>
    </div>
    <div className="below-grid">
      <Panel title="Runtime activity" description="Live deployments and usage are not connected in this foundation.">
        <EmptyState icon={Radio} title="No runtime data source" text="There is no cluster connection or deployment API yet. JCloud will not display invented health, usage, or deployment records." />
      </Panel>
      <Panel title="Architecture surface" description="Designed for services that cross cloud runtimes and Sui.">
        <div className="stack-flow">
          <div className="flow-node"><div className="flow-icon"><Code2 size={14} /></div><div className="flow-title">API / worker</div><div className="flow-caption">PROJECT DRAFTS</div></div><div className="flow-line" />
          <div className="flow-node"><div className="flow-icon"><Server size={14} /></div><div className="flow-title">DOKS runtime</div><div className="flow-caption">NOT CONNECTED</div></div><div className="flow-line" />
          <div className="flow-node"><div className="flow-icon"><Blocks size={14} /></div><div className="flow-title">Sui services</div><div className="flow-caption">ENDPOINT DRAFT</div></div>
        </div>
      </Panel>
    </div>
  </>;
}

function ProjectsPage({ data, save, notify }: { data: LocalData; save: (next: LocalData) => void; notify: (text: string) => void }) {
  const [projectName, setProjectName] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [environment, setEnvironment] = useState('Production');
  const [projectId, setProjectId] = useState(data.projects[0]?.id ?? '');
  const [projectError, setProjectError] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => { if (!projectId && data.projects[0]) setProjectId(data.projects[0].id); }, [data.projects, projectId]);
  const submitProject = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = projectName.trim();
    if (name.length < 2) { setProjectError('Project name must be at least 2 characters.'); return; }
    const next = { ...data, projects: [...data.projects, { id: newId(), workspaceId: data.workspace.id, name, createdAt: nowIso() }] };
    save(next); setProjectName(''); setProjectError(''); notify('Project draft saved in this browser.');
  };
  const submitService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = serviceName.trim();
    const problems: string[] = [];
    if (!projectId) problems.push('Create or select a project first.');
    if (name.length < 2) problems.push('Service name must be at least 2 characters.');
    if (repositoryUrl.trim() && !validUrl(repositoryUrl.trim())) problems.push('Use a public http or https repository URL without embedded credentials, query parameters, or fragments.');
    if (problems.length) { setErrors(problems); return; }
    save({ ...data, services: [...data.services, { id: newId(), projectId, name, repositoryUrl: repositoryUrl.trim(), environment }] });
    setServiceName(''); setRepositoryUrl(''); setErrors([]); notify('Service draft saved in this browser.');
  };
  const removeProject = (id: string) => {
    if (!window.confirm('Remove this local project draft and its service drafts?')) return;
    save({ ...data, projects: data.projects.filter(item => item.id !== id), services: data.services.filter(item => item.projectId !== id) });
    notify('Local project draft removed.');
  };
  const projectNames = useMemo(() => new Map(data.projects.map(project => [project.id, project.name])), [data.projects]);
  return <>
    <PageHead eyebrow="Control plane / 02" title="Projects" subtitle="Create a local project and service outline. These drafts do not connect a repository or create a runtime." />
    <DraftBanner />
    <div className="service-layout">
      <div className="resource-stack">
        <Panel title="Project drafts" description="Workspace: locally stored on this device." action={<span className="mono">{data.projects.length} DRAFT{data.projects.length === 1 ? '' : 'S'}</span>}>
          {data.projects.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Project</th><th>Services</th><th>Created in browser</th><th /></tr></thead><tbody>
            {data.projects.map(project => <tr key={project.id}><td>{project.name}</td><td>{data.services.filter(s => s.projectId === project.id).length} service drafts</td><td className="mono">{new Date(project.createdAt).toLocaleDateString()}</td><td><button className="button button-quiet button-danger" onClick={() => removeProject(project.id)}>Remove</button></td></tr>)}
          </tbody></table></div> : <EmptyState icon={Layers3} title="No project drafts" text="Start by naming a project. It will exist only in this browser until project APIs are available." />}
        </Panel>
        <Panel title="Service drafts" description="Repository URLs are notes only. No source code is fetched or built.">
          {data.services.length ? <div className="draft-list">{data.services.map(service => <div className="draft-item" key={service.id}><span className="draft-item-icon"><Code2 size={15} /></span><span className="draft-item-copy"><span className="draft-item-title">{service.name}</span><span className="draft-item-sub">{projectNames.get(service.projectId) ?? 'Project removed'} · {service.environment}{service.repositoryUrl ? ` · ${service.repositoryUrl}` : ' · no repository URL'}</span></span><Badge>Not deployed</Badge></div>)}</div> : <EmptyState icon={Code2} title="No service drafts yet" text="Add an API, worker, indexer, or another service boundary after creating a project." />}
        </Panel>
      </div>
      <div className="resource-stack">
        <Panel title="New project" description="The project is saved locally as a browser-only draft.">
          <form onSubmit={submitProject} noValidate>
            <Field label="Project name"><input className="input" value={projectName} onChange={event => setProjectName(event.target.value)} placeholder="e.g. Payments API" maxLength={60} /></Field>
            {projectError && <div className="validation">{projectError}</div>}
            <div className="form-footer"><span className="form-footnote">Names must contain at least 2 characters.</span><button className="button button-primary" type="submit"><Plus size={13} />Save project draft</button></div>
          </form>
        </Panel>
        <Panel title="Add a service" description="A service draft requires a project; deployment is unavailable.">
          <form onSubmit={submitService} noValidate>
            <div className="form-grid">
              <Field label="Project" className="span-2"><select className="select" value={projectId} onChange={event => setProjectId(event.target.value)}><option value="">Select a project</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Service name" className="span-2"><input className="input" value={serviceName} onChange={event => setServiceName(event.target.value)} placeholder="api, worker, indexer…" maxLength={60} /></Field>
              <Field label="Repository URL" className="span-2" hint="optional"><input className="input" value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/team/repository" /></Field>
              <Field label="Environment" className="span-2"><select className="select" value={environment} onChange={event => setEnvironment(event.target.value)}><option>Production</option><option>Preview</option><option>Development</option></select></Field>
            </div>
            {errors.length > 0 && <div className="validation">{errors.map(error => <div key={error}>{error}</div>)}</div>}
            <div className="form-footer"><span className="form-footnote">No repository connection, build, or deploy occurs.</span><button className="button button-primary" type="submit"><Plus size={13} />Save service draft</button></div>
          </form>
        </Panel>
      </div>
    </div>
  </>;
}

function ClustersPage({ data, save, notify }: { data: LocalData; save: (next: LocalData) => void; notify: (text: string) => void }) {
  const [provider, setProvider] = useState('DigitalOcean Kubernetes (DOKS)');
  const [region, setRegion] = useState('nyc3');
  const [nodes, setNodes] = useState('3');
  const [errors, setErrors] = useState<string[]>([]);
  const addDraft = (event: FormEvent) => {
    event.preventDefault();
    const count = Number(nodes);
    if (!Number.isInteger(count) || count < 1 || count > 100) { setErrors(['Node count must be a whole number from 1 to 100.']); return; }
    save({ ...data, clusters: [...data.clusters, { id: newId(), provider, region, connectionStatus: 'not-connected', nodeCount: count }] });
    setErrors([]); notify('Cluster target draft saved. No cluster was provisioned or connected.');
  };
  const deleteDraft = (id: string) => {
    if (!window.confirm('Remove this local cluster target draft?')) return;
    save({ ...data, clusters: data.clusters.filter(item => item.id !== id) }); notify('Cluster target draft removed.');
  };
  return <>
    <PageHead eyebrow="Control plane / 03" title="Clusters" subtitle="DOKS is your selected initial target. This screen records intent only; there is no DigitalOcean account connection." action={<button className="button locked-action" disabled title="Provider connection is not available"><ShieldCheck size={13} />Connect provider unavailable</button>} />
    <DraftBanner />
    <div className="service-layout">
      <div className="resource-stack">
        <Panel title="Kubernetes targets" description="These are configuration drafts, not clusters returned by a provider." action={<Badge tone="warning">No cluster connected</Badge>}>
          {data.clusters.length ? <div className="draft-list">{data.clusters.map(cluster => <div className="draft-item" key={cluster.id}><span className="draft-item-icon"><Boxes size={15} /></span><span className="draft-item-copy"><span className="draft-item-title">{cluster.provider}</span><span className="draft-item-sub">{cluster.region} · intended size {cluster.nodeCount} nodes · browser-only target</span></span><Badge tone="warning">Not connected</Badge><button className="button button-quiet button-danger" onClick={() => deleteDraft(cluster.id)}>Remove</button></div>)}</div> : <EmptyState icon={Boxes} title="No cluster target drafts" text="Choose a DOKS region and intended node count. No cluster health, capacity, or billing data will be inferred." />}
          <div className="cluster-empty-note"><AlertCircle size={13} /> Provider connection, credential storage, provisioning, and cluster health checks are unavailable.</div>
        </Panel>
        <Panel title="What happens next" description="Connection can only be enabled when a secure provider integration exists.">
          <div className="steps compact-steps">
            <div className="step"><span className="step-number"><Check size={12} /></span><span><span className="step-name">Record target intent</span><span className="step-note">Provider, region, and size stay on this browser.</span></span><Badge>Available</Badge></div>
            <div className="step"><span className="step-number">02</span><span><span className="step-name">Connect DigitalOcean account</span><span className="step-note">Requires a supported OAuth or secret integration.</span></span><Badge tone="warning">Unavailable</Badge></div>
            <div className="step"><span className="step-number">03</span><span><span className="step-name">Provision and inspect runtime</span><span className="step-note">No infrastructure actions or telemetry in this release.</span></span><Badge tone="warning">Unavailable</Badge></div>
          </div>
        </Panel>
      </div>
      <Panel title="Target configuration" description="Save desired cluster properties as a local draft.">
        <form onSubmit={addDraft} noValidate>
          <div className="form-grid">
            <Field label="Provider" className="span-2"><select className="select" value={provider} onChange={event => setProvider(event.target.value)}><option>DigitalOcean Kubernetes (DOKS)</option><option>Kubernetes (other provider)</option></select></Field>
            <Field label="Region"><select className="select" value={region} onChange={event => setRegion(event.target.value)}><option value="nyc3">New York · nyc3</option><option value="sfo3">San Francisco · sfo3</option><option value="ams3">Amsterdam · ams3</option><option value="sgp1">Singapore · sgp1</option><option value="lon1">London · lon1</option></select></Field>
            <Field label="Intended nodes"><input className="input" type="number" min="1" max="100" step="1" value={nodes} onChange={event => setNodes(event.target.value)} /></Field>
          </div>
          {errors.map(error => <div className="validation" key={error}>{error}</div>)}
          <div className="form-footer"><span className="form-footnote">A target draft does not incur provider cost.</span><button className="button button-primary" type="submit"><Plus size={13} />Save target draft</button></div>
        </form>
      </Panel>
    </div>
  </>;
}

function DomainsPage({ data, save, notify }: { data: LocalData; save: (next: LocalData) => void; notify: (text: string) => void }) {
  const [hostname, setHostname] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const host = hostname.trim().toLowerCase();
    if (!validHostname(host)) { setErrors(['Enter a valid hostname, such as api.example.com. Do not include a protocol or path.']); return; }
    if (data.domains.some(domain => domain.hostname.toLowerCase() === host)) { setErrors(['This hostname already exists in your local drafts.']); return; }
    save({ ...data, domains: [...data.domains, { id: newId(), serviceId, hostname: host, verificationStatus: 'not-verified', tlsStatus: 'not-configured' }] });
    setHostname(''); setErrors([]); notify('Hostname draft saved. DNS and TLS remain inactive.');
  };
  const deleteDraft = (id: string) => {
    if (!window.confirm('Remove this local hostname draft?')) return;
    save({ ...data, domains: data.domains.filter(item => item.id !== id) }); notify('Hostname draft removed.');
  };
  const serviceNames = useMemo(() => new Map(data.services.map(item => [item.id, item.name])), [data.services]);
  return <>
    <PageHead eyebrow="Control plane / 04" title="Domains" subtitle="Record hostname intent and service association. JCloud has no DNS zone, verifier, ingress, or certificate integration connected." action={<button className="button locked-action" disabled title="DNS verification and TLS are unavailable"><ShieldCheck size={13} />Verify / issue TLS unavailable</button>} />
    <DraftBanner />
    <div className="service-layout">
      <Panel title="Hostname drafts" description="Verification and TLS statuses are explicit placeholders, not live checks." action={<Badge tone="warning">DNS not connected</Badge>}>
        {data.domains.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Hostname</th><th>Service</th><th>DNS status</th><th>TLS status</th><th /></tr></thead><tbody>
          {data.domains.map(domain => <tr key={domain.id}><td className="mono">{domain.hostname}</td><td>{serviceNames.get(domain.serviceId) ?? 'Unassigned'}</td><td><Badge>Not verified</Badge></td><td><Badge>Not configured</Badge></td><td><button className="button button-quiet button-danger" onClick={() => deleteDraft(domain.id)}>Remove</button></td></tr>)}
        </tbody></table></div> : <EmptyState icon={Globe2} title="No hostname drafts" text="Add an intended hostname and optionally link it to a service draft. This does not change DNS." />}
        <div className="cluster-empty-note"><ShieldCheck size={13} /> DNS verification, ingress routing, certificate issuance, and renewal are unavailable.</div>
      </Panel>
      <Panel title="Add hostname" description="Draft a fully qualified domain name.">
        <form onSubmit={submit} noValidate><div className="form-grid">
          <Field label="Hostname" className="span-2" hint="no https://"><input className="input" value={hostname} onChange={event => setHostname(event.target.value)} placeholder="api.example.com" /></Field>
          <Field label="Service" className="span-2"><select className="select" value={serviceId} onChange={event => setServiceId(event.target.value)}><option value="">Leave unassigned</option>{data.services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></Field>
        </div>
        {errors.map(error => <div className="validation" key={error}>{error}</div>)}
        <div className="form-footer"><span className="form-footnote">Hostname validation is local only.</span><button className="button button-primary" type="submit"><Plus size={13} />Save hostname draft</button></div></form>
      </Panel>
    </div>
  </>;
}

function SuiPage({ data, save, notify }: { data: LocalData; save: (next: LocalData) => void; notify: (text: string) => void }) {
  const existing = data.sui;
  const [network, setNetwork] = useState(existing?.network ?? 'Testnet');
  const [rpcEndpoint, setRpcEndpoint] = useState(existing?.rpcEndpoint ?? '');
  const [graphqlEndpoint, setGraphqlEndpoint] = useState(existing?.graphqlEndpoint ?? '');
  const [packageId, setPackageId] = useState(existing?.packageId ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems: string[] = [];
    if (rpcEndpoint.trim() && !validUrl(rpcEndpoint.trim())) problems.push('RPC endpoint must be a valid http or https URL.');
    if (graphqlEndpoint.trim() && !validUrl(graphqlEndpoint.trim())) problems.push('GraphQL endpoint must be a valid http or https URL.');
    if (packageId.trim() && !/^0x[0-9a-fA-F]{1,64}$/.test(packageId.trim())) problems.push('Move package ID must be a 0x-prefixed hexadecimal address.');
    if (problems.length) { setErrors(problems); return; }
    save({ ...data, sui: { id: existing?.id ?? newId(), network, rpcEndpoint: '', graphqlEndpoint: '', packageId: packageId.trim(), status: 'draft' } });
    setRpcEndpoint('');
    setGraphqlEndpoint('');
    setErrors([]); notify('Sui network and package references saved. Endpoint URLs were not stored or tested.');
  };
  const reset = () => {
    if (!window.confirm('Remove the Sui connection draft from this browser?')) return;
    save({ ...data, sui: null }); setNetwork('Testnet'); setRpcEndpoint(''); setGraphqlEndpoint(''); setPackageId(''); notify('Sui settings draft removed.');
  };
  return <>
    <PageHead eyebrow="Control plane / 05" title="Sui connectivity" subtitle="Configure endpoint references and Move package IDs for Sui-aware services. No wallet, chain query, or transaction path is active." action={<Badge tone={existing ? 'ready' : 'warning'}>{existing ? 'Draft saved locally' : 'No network connection'}</Badge>} />
    <DraftBanner />
    <div className="service-layout">
      <div className="resource-stack">
        <Panel title="Connection settings" description="Public endpoint URLs can be entered temporarily for format checking, but are never saved or contacted.">
          <form onSubmit={submit} noValidate>
            <div className="form-grid">
              <Field label="Network"><select className="select" value={network} onChange={event => setNetwork(event.target.value)}><option>Mainnet</option><option>Testnet</option><option>Devnet</option><option>Local</option></select></Field>
              <Field label="Connection status"><input className="input" readOnly value={existing ? 'Draft only · not tested' : 'Not connected'} /></Field>
              <Field label="Public RPC endpoint" className="span-2" hint="session only"><input className="input" value={rpcEndpoint} onChange={event => setRpcEndpoint(event.target.value)} placeholder="https://fullnode.testnet.sui.io:443" autoComplete="off" /></Field>
              <Field label="Public GraphQL endpoint" className="span-2" hint="session only"><input className="input" value={graphqlEndpoint} onChange={event => setGraphqlEndpoint(event.target.value)} placeholder="https://graphql.testnet.sui.io/graphql" autoComplete="off" /></Field>
              <Field label="Move package ID" className="span-2" hint="optional"><input className="input mono-input" value={packageId} onChange={event => setPackageId(event.target.value)} placeholder="0x… package address" /></Field>
            </div>
            {errors.map(error => <div className="validation" key={error}>{error}</div>)}
            <div className="form-footer"><span className="form-footnote">Do not enter tokenized URLs. Endpoint values are cleared and never saved or contacted.</span><span style={{ display: 'flex', gap: 7 }}>{existing && <button type="button" className="button button-secondary" onClick={reset}>Remove draft</button>}<button className="button button-primary" type="submit"><Check size={13} />Save Sui draft</button></span></div>
          </form>
        </Panel>
        <Panel title="Package references" description="Move package IDs are labels only; publishing, inspection, and transaction execution are not available.">
          {existing?.packageId ? <div className="draft-item"><span className="draft-item-icon"><Blocks size={15} /></span><span className="draft-item-copy"><span className="draft-item-title">Move package reference</span><span className="draft-item-sub mono">{existing.packageId}</span></span><Badge>Reference only</Badge></div> : <EmptyState icon={Blocks} title="No package reference" text="Add a 0x-prefixed package ID to keep a local reference associated with this connection draft." />}
        </Panel>
      </div>
      <div className="resource-stack">
        <Panel title="Sui operations" description="Control-plane connectivity is not chain activity.">
          <div className="switch-row"><div><div className="switch-title">RPC health checks</div><div className="switch-note">Unavailable until a secure endpoint-check integration exists.</div></div><Badge tone="warning">Unavailable</Badge></div>
          <div className="switch-row"><div><div className="switch-title">Wallet connection</div><div className="switch-note">No wallet adapter or signing flow is enabled.</div></div><Badge tone="warning">Unavailable</Badge></div>
          <div className="switch-row"><div><div className="switch-title">Transactions & events</div><div className="switch-note">No chain queries or activity data are shown.</div></div><Badge tone="warning">Unavailable</Badge></div>
        </Panel>
        <Callout>Never paste signing keys or private credentials here. This draft form does not store secrets securely.</Callout>
      </div>
    </div>
  </>;
}

function SettingsPage({ data, save, notify }: { data: LocalData; save: (next: LocalData) => void; notify: (text: string) => void }) {
  const [name, setName] = useState(data.workspace.name);
  useEffect(() => setName(data.workspace.name), [data.workspace.name]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) { notify('Workspace name must be at least 2 characters.'); return; }
    save({ ...data, workspace: { ...data.workspace, name: clean } }); notify('Workspace name saved in this browser.');
  };
  return <>
    <PageHead eyebrow="Control plane / 06" title="Workspace settings" subtitle="Small, local workspace preferences for this first JCloud control-plane foundation." />
    <DraftBanner />
    <div className="settings-layout">
      <div className="resource-stack">
        <Panel title="Workspace basics" description="The workspace name is stored locally and is not synced to an account.">
          <form onSubmit={submit}>
            <Field label="Workspace name"><input className="input" value={name} maxLength={60} onChange={event => setName(event.target.value)} /></Field>
            <div className="form-footer"><span className="form-footnote">At least 2 characters. This browser's draft data is not shared.</span><button className="button button-primary" type="submit"><Check size={13} />Save workspace</button></div>
          </form>
        </Panel>
        <Panel title="Control-plane availability" description="Explicit boundaries in the current foundation.">
          <div className="availability-grid">
            {[
              ['Deployments and runtime', 'Unavailable', 'No build, deploy, restart, logs, or metrics APIs.'],
              ['Secrets and environment values', 'Unavailable', 'No secret storage. Do not enter credentials in draft fields.'],
              ['Domains and certificates', 'Unavailable', 'No DNS verifier, ingress, or certificate issuer.'],
              ['Billing and provider actions', 'Unavailable', 'No cloud account is connected; no usage or cost data exists.'],
            ].map(([title, state, note]) => <div className="availability-row" key={title}><span><strong>{title}</strong><small>{note}</small></span><Badge tone="warning">{state}</Badge></div>)}
          </div>
        </Panel>
      </div>
      <Panel title="Browser draft data" description="Local drafts are saved to this browser's local storage.">
        <div className="local-count"><div><span className="local-count-value">{data.projects.length}</span><span className="local-count-label">project drafts</span></div><div><span className="local-count-value">{data.services.length}</span><span className="local-count-label">service drafts</span></div><div><span className="local-count-value">{data.domains.length}</span><span className="local-count-label">hostname drafts</span></div></div>
        <div className="settings-foot">Cluster and Sui settings remain local as well. Clearing browser storage removes all drafts. No account sync or workspace membership is configured.</div>
        <Callout>There is no billing, API key, or member management in this foundation. No secret values are collected.</Callout>
      </Panel>
    </div>
  </>;
}

function WorkspaceRedirect() { const [, setLocation] = useLocation(); useEffect(() => setLocation('/settings'), [setLocation]); return null; }

function ConsoleApp() {
  const [location, setLocation] = useLocation();
  const [data, setData] = useState<LocalData>(readSaved);
  const toast = useToast();
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* Browser storage can be unavailable; drafts remain in memory. */ } }, [data]);
  const go = (path: string) => setLocation(path);
  const save = (next: LocalData) => setData(next);
  const route = location.replace(/\/$/, '') || '/';
  return <>
    <Shell path={route} workspace={data.workspace} onWorkspaceClick={() => go('/settings')}>
      <Switch>
        <Route path="/" component={() => <Overview data={data} go={go} />} />
        <Route path="/projects" component={() => <ProjectsPage data={data} save={save} notify={toast.notify} />} />
        <Route path="/clusters" component={() => <ClustersPage data={data} save={save} notify={toast.notify} />} />
        <Route path="/domains" component={() => <DomainsPage data={data} save={save} notify={toast.notify} />} />
        <Route path="/sui" component={() => <SuiPage data={data} save={save} notify={toast.notify} />} />
        <Route path="/settings" component={() => <SettingsPage data={data} save={save} notify={toast.notify} />} />
        <Route component={NotFound} />
      </Switch>
    </Shell>
    {toast.node}
  </>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><ErrorBoundary><ConsoleApp /></ErrorBoundary></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;
