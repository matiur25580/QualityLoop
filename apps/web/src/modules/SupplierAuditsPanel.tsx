import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, Plus, RefreshCw, ShieldCheck } from "lucide-react";
type Audit = { _id: string; reference: string; title: string; scope: string; auditType: string; status: string; scheduledAt: string; criteria: { key: string; label: string }[]; results: { key: string; outcome: string; notes?: string; severity?: string }[]; findings: { key: string; outcome: string; notes?: string; severity?: string; correctiveActionId?: { reference: string; status: string } }[]; supplierId?: { code?: string; name?: string } };
type Props = { organizationId: string; token: string; role: string };
const checklist = [{ key: "qms", label: "Quality management system" }, { key: "traceability", label: "Material and lot traceability" }, { key: "process-control", label: "Process controls and records" }];
export default function SupplierAuditsPanel({ organizationId, token, role }: Props) {
  const [items, setItems] = useState<Audit[]>([]);
  const [suppliers, setSuppliers] = useState<{ _id: string; code: string; name: string }[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState("");
  const [auditType, setAuditType] = useState("initial_qualification");
  const [scheduledAt, setScheduledAt] = useState("");
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [severity, setSeverity] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const canManage = ["owner", "admin", "quality_manager", "quality_engineer"].includes(role);
  const request = useCallback(async (path: string, init: RequestInit = {}) => fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers }, credentials: "include" }), [token]);
  const load = useCallback(async () => {
    const [auditsResponse, suppliersResponse] = await Promise.all([request(`/api/organizations/${organizationId}/supplier-audits?limit=50`), request(`/api/organizations/${organizationId}/suppliers?limit=100`)]);
    if (!auditsResponse.ok) throw new Error("Could not load supplier audits.");
    const data = await auditsResponse.json() as { items: Audit[] }; setItems(data.items);
    if (suppliersResponse.ok) { const supplierData = await suppliersResponse.json() as { items: { _id: string; code: string; name: string }[] }; setSuppliers(supplierData.items); }
  }, [organizationId, request]);
  useEffect(() => { load().catch(error => setMessage(error instanceof Error ? error.message : "Could not load audits.")); }, [load]);
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await request(`/api/organizations/${organizationId}/supplier-audits`, { method: "POST", body: JSON.stringify({ supplierId, reference, title, scope, auditType, scheduledAt: new Date(scheduledAt).toISOString(), criteria: checklist }) });
      const data = await response.json() as { error?: { message?: string; code?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Could not create audit.");
      setReference(""); setTitle(""); setScope(""); setMessage("Audit plan created."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create audit."); }
    finally { setBusy(false); }
  }
  async function createFindingAction(item: Audit, finding: Audit["findings"][number]) {
    setBusy(true); setMessage("");
    try {
      const reference = `SCAR-${item.reference.slice(0, 12)}-${finding.key.slice(0, 8)}-${Date.now().toString(36)}`.toUpperCase();
      const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      const response = await request(`/api/organizations/${organizationId}/supplier-audits/${item._id}/findings/${encodeURIComponent(finding.key)}/corrective-action`, { method: "POST", body: JSON.stringify({ reference, dueDate, priority: finding.severity === "critical" ? "critical" : "high" }) });
      const data = await response.json() as { error?: { message?: string; code?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Could not create corrective action.");
      await load(); setMessage(`Corrective action ${reference} linked to finding.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create corrective action."); }
    finally { setBusy(false); }
  }
  async function transition(item: Audit, status: string, extra: Record<string, unknown> = {}) {
    setBusy(true); setMessage("");
    try {
      const response = await request(`/api/organizations/${organizationId}/supplier-audits/${item._id}/status`, { method: "PATCH", body: JSON.stringify({ status, ...extra }) });
      const data = await response.json() as { error?: { message?: string; code?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Audit update failed.");
      await load(); setMessage("Audit updated.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Audit update failed."); }
    finally { setBusy(false); }
  }
  return <section className="audit-panel">
    <div className="audit-heading"><div><h2>Supplier audit register</h2><p>Qualification and periodic audits with recorded checklist findings and quality review.</p></div><button className="refresh-button" onClick={() => void load()}><RefreshCw size={14}/> Refresh</button></div>
    {message && <p className="feedback">{message}</p>}
    {canManage && <form className="audit-form" onSubmit={create}>
      <div className="audit-fields">
        <label>Supplier<select required value={supplierId} onChange={event => setSupplierId(event.target.value)}><option value="">Select supplier</option>{suppliers.map(supplier => <option key={supplier._id} value={supplier._id}>{supplier.code} · {supplier.name}</option>)}</select></label>
        <label>Audit reference<input required value={reference} onChange={event => setReference(event.target.value)} placeholder="AUD-2026-001"/></label>
        <label>Audit type<select value={auditType} onChange={event => setAuditType(event.target.value)}><option value="initial_qualification">Initial qualification</option><option value="periodic">Periodic</option><option value="process">Process</option><option value="remote">Remote documentary</option></select></label>
        <label>Scheduled date<input required type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)}/></label>
        <label className="audit-wide">Title<input required minLength={3} value={title} onChange={event => setTitle(event.target.value)} placeholder="Supplier quality system assessment"/></label>
        <label className="audit-wide">Scope<textarea required minLength={10} value={scope} onChange={event => setScope(event.target.value)} placeholder="Define the processes, locations and evidence within scope."/></label>
      </div><p className="audit-hint">Checklist snapshot: quality management, lot traceability and process controls. Extend the criteria in the API for organization-specific audits.</p>
      <button className="primary-button" disabled={busy || !supplierId}><Plus size={15}/> Create audit plan</button>
    </form>}
    <div className="audit-list">{items.map(item => <article className="audit-card" key={item._id}>
      <div className="audit-card-top"><div><span className="audit-ref">{item.reference} · {item.auditType.replaceAll("_", " ")}</span><h3>{item.title}</h3><p>{item.supplierId?.code} · {item.supplierId?.name} · {new Date(item.scheduledAt).toLocaleDateString()}</p></div><span className={`audit-status audit-${item.status}`}>{item.status.replaceAll("_", " ")}</span></div>
      <p className="audit-scope">{item.scope}</p>
      {item.results.length > 0 && <div className="audit-results">{item.results.map(result => <div key={result.key}><span>{item.criteria.find(criterion => criterion.key === result.key)?.label ?? result.key}</span><strong>{result.outcome.replaceAll("_", " ")}</strong>{result.notes && <small>{result.notes}</small>}</div>)}</div>}
      {item.findings.length > 0 && <div className="audit-finding-list">{item.findings.map(finding => <div className="audit-finding-row" key={finding.key}><div><strong>{finding.severity ?? "unrated"} · {finding.key}</strong><p>{finding.notes}</p></div>{finding.correctiveActionId ? <span className="audit-linked-scar">{finding.correctiveActionId.reference} · {finding.correctiveActionId.status.replaceAll("_", " ")}</span> : canManage && <button disabled={busy || item.status === "closed"} onClick={() => void createFindingAction(item, finding)}>Create linked SCAR</button>}</div>)}</div>}
      {canManage && <div className="audit-actions">
        {item.status === "draft" && <button disabled={busy} onClick={() => void transition(item, "scheduled")}>Schedule</button>}
        {item.status === "scheduled" && <button disabled={busy} onClick={() => void transition(item, "in_progress")}>Start audit</button>}
        {item.status === "in_progress" && <><div className="audit-checklist">{item.criteria.map(criterion => <label key={criterion.key}>{criterion.label}<select value={outcomes[`${item._id}:${criterion.key}`] ?? "pass"} onChange={event => setOutcomes(current => ({ ...current, [`${item._id}:${criterion.key}`]: event.target.value }))}><option value="pass">Pass</option><option value="fail">Fail</option><option value="not_applicable">Not applicable</option></select>{(outcomes[`${item._id}:${criterion.key}`] ?? "pass") === "fail" && <><input placeholder="Finding notes" value={notes[`${item._id}:${criterion.key}`] ?? ""} onChange={event => setNotes(current => ({ ...current, [`${item._id}:${criterion.key}`]: event.target.value }))}/><select value={severity[`${item._id}:${criterion.key}`] ?? "major"} onChange={event => setSeverity(current => ({ ...current, [`${item._id}:${criterion.key}`]: event.target.value }))}><option value="critical">Critical</option><option value="major">Major</option><option value="minor">Minor</option></select></>}</label>)}</div><button disabled={busy} onClick={() => void transition(item, "submitted", { results: item.criteria.map(criterion => { const key = `${item._id}:${criterion.key}`; const outcome = outcomes[key] ?? "pass"; return { key: criterion.key, outcome, ...(outcome === "fail" ? { notes: notes[key], severity: severity[key] ?? "major" } : {}) }; }) })}>Submit findings</button></>}
        {item.status === "submitted" && <><button disabled={busy} onClick={() => void transition(item, "accepted", { decision: "accepted", notes: "Audit reviewed and accepted." })}>Accept audit</button><button disabled={busy} onClick={() => void transition(item, "in_progress", { decision: "rework", notes: "Additional audit work required." })}>Return for rework</button></>}
        {item.status === "accepted" && <button disabled={busy} onClick={() => void transition(item, "closed")}>Close audit</button>}
      </div>}
      {item.status === "accepted" && item.findings.some(finding => finding.severity === "critical" || finding.severity === "major") && <p className="audit-hint"><ShieldCheck size={13}/> Link every critical/major finding to a SCAR, then complete its supplier response, quality review, effective verification and closure.</p>}
    </article>)}
    {items.length === 0 && <div className="audit-empty"><ClipboardCheck size={24}/><strong>No supplier audits yet</strong><span>Create an audit plan to start supplier qualification.</span></div>}</div>
    <p className="audit-disclaimer">Audit records support internal quality review. They do not constitute external certification or independent assurance.</p>
  </section>;
}
