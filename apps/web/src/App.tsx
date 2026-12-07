import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, SearchCheck, ShieldCheck, Factory, FileCheck2, LogOut, Building2, Boxes, Truck, ClipboardList, AlertTriangle, Gauge, Plus, RefreshCw, Award, ClipboardPenLine } from "lucide-react";
import SupplierScorecardsPanel from "./modules/SupplierScorecardsPanel.js";
import SupplierCorrectiveActionsPanel from "./modules/SupplierCorrectiveActionsPanel.js";
import SupplierAuditsPanel from "./modules/SupplierAuditsPanel.js";
type Organization = { id: string; name: string; slug: string; role: string };
type User = { id: string; fullName: string; email: string };
type Tab = "overview" | "facilities" | "suppliers" | "products" | "plans" | "inspections" | "nonconformances" | "capas" | "supplierScorecards" | "supplierCorrectiveActions" | "supplierAudits";
type Row = Record<string, unknown>;
type AuthResponse = { accessToken: string; user: User; organizations: Organization[]; error?: { message?: string; code?: string } };
const tabs: { id: Tab; label: string; icon: typeof Gauge; endpoint?: string }[] = [
  { id: "overview", label: "Overview", icon: Gauge }, { id: "supplierScorecards", label: "Supplier scorecards", icon: Award, endpoint: "supplier-scorecards" }, { id: "supplierCorrectiveActions", label: "Supplier corrective actions", icon: ClipboardPenLine, endpoint: "supplier-corrective-actions" }, { id: "supplierAudits", label: "Supplier audits", icon: ClipboardCheck, endpoint: "supplier-audits" }, { id: "facilities", label: "Facilities", icon: Building2, endpoint: "facilities" },
  { id: "suppliers", label: "Suppliers", icon: Truck, endpoint: "suppliers" }, { id: "products", label: "Products", icon: Boxes, endpoint: "products" },
  { id: "plans", label: "Inspection plans", icon: ClipboardList, endpoint: "inspection-plans" }, { id: "inspections", label: "Inspections", icon: ClipboardCheck, endpoint: "inspections" },
  { id: "nonconformances", label: "Non-conformances", icon: AlertTriangle, endpoint: "non-conformances" }, { id: "capas", label: "CAPA", icon: ShieldCheck, endpoint: "capas" },
];
const labels: Record<string, string> = { code: "Code", name: "Name", sku: "SKU", title: "Title", version: "Version", status: "Status", inspectionNumber: "Inspection", outcome: "Outcome", severity: "Severity", lotNumber: "Lot", inspectionType: "Type", dueDate: "Due date" };
export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrg] = useState<Organization | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [rows, setRows] = useState<Row[]>([]);
  const [overview, setOverview] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const request = useCallback(async (path: string, init: RequestInit = {}, currentToken = token) => {
    const headers = new Headers(init.headers);
    if (currentToken) headers.set("Authorization", `Bearer ${currentToken}`);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return fetch(path, { ...init, headers, credentials: "include" });
  }, [token]);
  const restoreSession = useCallback(async () => {
    const response = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
    if (!response.ok) throw new Error("No active session");
    const refreshed = await response.json() as { accessToken: string };
    const meResponse = await request("/api/auth/me", {}, refreshed.accessToken);
    if (!meResponse.ok) throw new Error("Session could not be restored");
    const me = await meResponse.json() as { user: User; organizations: Organization[] };
    setToken(refreshed.accessToken); setUser(me.user); setOrganizations(me.organizations); setActiveOrg(me.organizations[0] ?? null);
  }, [request]);
  useEffect(() => { restoreSession().catch(() => undefined).finally(() => setLoading(false)); }, [restoreSession]);
  const loadRows = useCallback(async () => {
    if (!token || !activeOrg) return;
    const current = tabs.find(item => item.id === tab);
    if (!current?.endpoint) { setRows([]); return; }
    const response = await request(`/api/organizations/${activeOrg.id}/${current.endpoint}`);
    if (!response.ok) { const data = await response.json().catch(() => ({})) as { error?: { message?: string; code?: string } }; throw new Error(data.error?.message ?? data.error?.code ?? "Could not load records"); }
    const data = await response.json() as { items?: Row[] }; setRows(data.items ?? []);
  }, [token, activeOrg, tab, request]);
  const loadOverview = useCallback(async () => {
    if (!token || !activeOrg) return;
    const endpoints = ["facilities", "suppliers", "products", "inspection-plans", "inspections", "non-conformances", "capas", "supplier-scorecards", "supplier-corrective-actions", "supplier-audits"];
    const entries = await Promise.all(endpoints.map(async endpoint => {
      const response = await request(`/api/organizations/${activeOrg.id}/${endpoint}?limit=1`);
      if (!response.ok) return [endpoint, 0] as const;
      const data = await response.json() as { pagination?: { total?: number } }; return [endpoint, data.pagination?.total ?? 0] as const;
    }));
    setOverview(Object.fromEntries(entries));
  }, [token, activeOrg, request]);
  useEffect(() => {
    setError("");
    if (tab === "overview") loadOverview().catch(err => setError(err instanceof Error ? err.message : "Could not load overview"));
    else loadRows().catch(err => setError(err instanceof Error ? err.message : "Could not load records"));
  }, [tab, activeOrg, token, loadRows, loadOverview]);
  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body = mode === "register" ? { fullName, email, password, organizationName } : { email, password };
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "include" });
      const data = await response.json() as AuthResponse;
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Authentication failed");
      setToken(data.accessToken); setUser(data.user); setOrganizations(data.organizations); setActiveOrg(data.organizations[0] ?? null); setPassword("");
    } catch (err) { setError(err instanceof Error ? err.message : "Authentication failed"); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (token) await request("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setToken(null); setUser(null); setOrganizations([]); setActiveOrg(null); setRows([]); setOverview({});
  }
  async function createRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!token || !activeOrg) return;
    const current = tabs.find(item => item.id === tab); if (!current?.endpoint) return;
    const form = new FormData(event.currentTarget); const value = (key: string) => String(form.get(key) ?? "").trim();
    let body: Row = {};
    if (tab === "facilities") body = { code: value("code"), name: value("name"), timezone: value("timezone") || "UTC" };
    if (tab === "suppliers") body = { code: value("code"), name: value("name"), contactName: value("contactName") || undefined, contactEmail: value("contactEmail") || undefined };
    if (tab === "products") body = { sku: value("sku"), name: value("name"), category: value("category") || undefined, unitOfMeasure: value("unitOfMeasure") };
    if (tab === "plans") {
      const label = value("checkpointLabel"); const valueType = value("valueType") as "number" | "text" | "boolean";
      const acceptance = valueType === "number" ? { min: Number(value("min")), max: Number(value("max")) } : valueType === "boolean" ? { expected: true } : { allowedValues: value("allowedValues").split(",").map(v => v.trim()).filter(Boolean) };
      body = { code: value("code"), title: value("title"), inspectionType: value("inspectionType"), checkpoints: [{ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label, valueType, required: true, acceptance }] };
    }
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await request(`/api/organizations/${activeOrg.id}/${current.endpoint}`, { method: "POST", body: JSON.stringify(body) });
      const data = await response.json() as { error?: { message?: string; code?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Could not create record");
      setSuccess("Record created successfully."); event.currentTarget.reset(); await loadRows(); await loadOverview();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not create record"); }
    finally { setBusy(false); }
  }
  if (loading) return <main className="auth-shell"><div className="loading-card">Restoring secure workspace…</div></main>;
  if (!user || !token) return <main className="auth-shell">
    <div className="auth-brand"><span className="brand-mark">Q</span><span>QualityLoop</span></div>
    <section className="auth-card"><div className="eyebrow"><ShieldCheck size={14} /> QUALITY OPERATIONS PLATFORM</div><h1>{mode === "register" ? "Create your workspace." : "Welcome back."}</h1><p className="auth-intro">Bring inspections, supplier quality, defects, and corrective actions into one traceable workspace.</p>
      <form onSubmit={submitAuth} className="auth-form">
        {mode === "register" && <><label>Full name<input required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your full name" /></label><label>Organization name<input required minLength={2} maxLength={140} value={organizationName} onChange={e => setOrganizationName(e.target.value)} placeholder="Acme Manufacturing" /></label></>}
        <label>Work email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" /></label><label>Password<input required type="password" minLength={mode === "register" ? 12 : 1} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 12 characters" : "Your password"} /></label>
        {error && <p className="feedback error">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create secure workspace" : "Sign in"}</button>
      </form><button className="text-button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "New to QualityLoop? Create an organization" : "Already registered? Sign in"}</button>
    </section><p className="auth-foot">Secure sessions · Organization-scoped quality data · Auditable workflows</p>
  </main>;
  const active = tabs.find(item => item.id === tab)!;
  const canManage = ["owner", "admin", "quality_manager"].includes(activeOrg?.role ?? "");
  const canCreate = canManage || (tab === "inspections" && ["quality_engineer", "inspector"].includes(activeOrg?.role ?? "")) || (tab === "nonconformances" && ["quality_engineer", "inspector", "production_supervisor"].includes(activeOrg?.role ?? ""));
  const countKeys = ["facilities", "suppliers", "products", "inspection-plans", "inspections", "non-conformances", "capas", "supplier-scorecards", "supplier-corrective-actions", "supplier-audits"];
  const overviewLabels: Record<string, string> = { facilities: "Facilities", suppliers: "Suppliers", products: "Products", "inspection-plans": "Inspection plans", inspections: "Inspections", "non-conformances": "Non-conformances", capas: "CAPA records", "supplier-scorecards": "Supplier scorecards", "supplier-corrective-actions": "Supplier corrective actions", "supplier-audits": "Supplier audits" };
  const columns = tab === "facilities" ? ["code", "name", "status"] : tab === "suppliers" ? ["code", "name", "status"] : tab === "products" ? ["sku", "name", "category", "status"] : tab === "plans" ? ["code", "title", "version", "inspectionType", "status"] : tab === "inspections" ? ["inspectionNumber", "lotNumber", "outcome", "status"] : tab === "nonconformances" ? ["code", "title", "severity", "status"] : ["code", "status", "dueDate"];
  return <main className="app-shell">
    <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">Q</span><span>QualityLoop</span></a><div className="side-label">WORKSPACE</div><nav>{tabs.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><Icon size={17} />{item.label}</button>; })}</nav><div className="sidebar-bottom"><span className="status-dot" /> Secure tenant session</div></aside>
    <section className="main-area"><header className="topbar"><div><span className="breadcrumb">QUALITY OPERATIONS / </span><strong>{active.label}</strong></div><div className="top-actions"><select className="org-select" value={activeOrg?.id ?? ""} onChange={e => setActiveOrg(organizations.find(org => org.id === e.target.value) ?? null)}>{organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select><span className="user-chip">{user.fullName}</span><button className="icon-button" onClick={logout} title="Sign out"><LogOut size={16} /></button></div></header>
      <div className="page-content"><div className="page-heading"><div><div className="eyebrow"><Factory size={14} /> MANUFACTURING QUALITY MANAGEMENT</div><h1>{tab === "overview" ? "Quality overview" : active.label}</h1><p>{tab === "overview" ? "A live view of the quality records in your organization workspace." : `Manage ${active.label.toLowerCase()} within ${activeOrg?.name ?? "your organization"}.`}</p></div><button className="refresh-button" onClick={() => tab === "overview" ? void loadOverview() : void loadRows()}><RefreshCw size={15} /> Refresh</button></div>
        {error && <p className="feedback error">{error}</p>}{success && <p className="feedback success">{success}</p>}
        {tab === "overview" && <><div className="metric-grid">{countKeys.map(key => <article className="metric-card" key={key}><span>{overviewLabels[key]}</span><strong>{overview[key] ?? "—"}</strong><small>Organization records</small></article>)}</div><div className="overview-note"><div className="note-icon"><FileCheck2 size={20} /></div><div><strong>Traceability is built into the workflow</strong><p>Inspection plans define acceptance criteria. Submitted inspections are evaluated consistently, and failed checks can create non-conformance records for structured follow-up.</p></div></div><div className="module-grid"><article className="module-card"><div className="module-icon"><ClipboardCheck size={20} /></div><h2>Inspection control</h2><p>Versioned plans and recorded checkpoint results.</p></article><article className="module-card"><div className="module-icon"><SearchCheck size={20} /></div><h2>Non-conformance</h2><p>Containment, investigation, and controlled status transitions.</p></article><article className="module-card"><div className="module-icon"><ShieldCheck size={20} /></div><h2>Corrective action</h2><p>CAPA ownership, due dates, and effectiveness review.</p></article></div></>}
        {tab === "supplierScorecards" && activeOrg && token && <SupplierScorecardsPanel organizationId={activeOrg.id} token={token} role={activeOrg.role} />}
        {tab === "supplierCorrectiveActions" && activeOrg && token && <SupplierCorrectiveActionsPanel organizationId={activeOrg.id} token={token} role={activeOrg.role} />}
        {tab === "supplierAudits" && activeOrg && token && <SupplierAuditsPanel organizationId={activeOrg.id} token={token} role={activeOrg.role} />}
        {tab !== "overview" && tab !== "supplierScorecards" && tab !== "supplierCorrectiveActions" && tab !== "supplierAudits" && <div className="content-grid"><article className="data-card"><div className="card-heading"><span>{active.label}</span><span className="count-pill">{rows.length} shown</span></div><div className="table-wrap"><table><thead><tr>{columns.map(column => <th key={column}>{labels[column] ?? column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={String(row._id ?? index)}>{columns.map(column => <td key={column}>{String(row[column] ?? "—")}</td>)}</tr>)}{rows.length === 0 && <tr><td colSpan={columns.length} className="empty-state">No records yet. Create the first record using the form.</td></tr>}</tbody></table></div></article>
          {canCreate && ["facilities", "suppliers", "products", "plans"].includes(tab) && <article className="form-card"><div className="card-heading"><Plus size={17} /> Create {active.label.slice(0, -1).toLowerCase()}</div><form className="record-form" onSubmit={createRecord}>
            {tab === "facilities" && <><label>Facility code<input name="code" required placeholder="PLANT-01" /></label><label>Facility name<input name="name" required placeholder="North production site" /></label><label>Timezone<input name="timezone" placeholder="Asia/Kolkata" /></label></>}
            {tab === "suppliers" && <><label>Supplier code<input name="code" required placeholder="SUP-001" /></label><label>Supplier name<input name="name" required placeholder="Precision Components Ltd." /></label><label>Contact name<input name="contactName" /></label><label>Contact email<input name="contactEmail" type="email" /></label></>}
            {tab === "products" && <><label>SKU<input name="sku" required placeholder="COMP-1001" /></label><label>Product name<input name="name" required placeholder="Precision housing" /></label><label>Category<input name="category" placeholder="Machined component" /></label><label>Unit of measure<input name="unitOfMeasure" required placeholder="piece" /></label></>}
            {tab === "plans" && <><label>Plan code<input name="code" required placeholder="FINAL-01" /></label><label>Plan title<input name="title" required placeholder="Final dimensional inspection" /></label><label>Inspection type<select name="inspectionType"><option value="incoming">Incoming</option><option value="in_process">In process</option><option value="final">Final</option></select></label><label>Checkpoint label<input name="checkpointLabel" required placeholder="Outer diameter" /></label><label>Value type<select name="valueType"><option value="number">Numeric</option><option value="text">Text</option><option value="boolean">Pass / fail</option></select></label><label>Minimum (numeric)<input name="min" type="number" step="any" defaultValue="0" /></label><label>Maximum (numeric)<input name="max" type="number" step="any" defaultValue="100" /></label><label>Allowed text values<input name="allowedValues" placeholder="accepted, approved" /></label></>}
            <button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Create record"}</button>
          </form></article>}
          {!canCreate && <article className="form-card permission-card"><ShieldCheck size={22} /><strong>Read-only access</strong><p>Your organization role can view these records but cannot create or manage them.</p></article>}
        </div>}
      </div><footer className="app-footer"><span>QualityLoop</span><span>Organization: {activeOrg?.slug ?? "—"} · Role: {activeOrg?.role?.replace("_", " ") ?? "member"}</span></footer>
    </section>
  </main>;
}
