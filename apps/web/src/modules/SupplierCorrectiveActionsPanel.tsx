import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, RefreshCw } from "lucide-react";

type Supplier = { _id: string; code: string; name: string };
type Action = {\n  sourceAuditId?: { reference: string; title: string; status: string } | string; sourceFindingKey?: string;
  _id: string; reference: string; title: string; problemStatement: string; priority: string; status: string; dueDate: string;
  supplierId: Supplier | string;
  supplierResponse?: { rootCause?: string; containment?: string; correctiveAction?: string; preventiveAction?: string };
  review?: { decision?: string; notes?: string };
  verification?: { result?: string; notes?: string };
};
type Props = { organizationId: string; token: string; role: string };
export default function SupplierCorrectiveActionsPanel({ organizationId, token, role }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<Action[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [title, setTitle] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [requestedResponse, setRequestedResponse] = useState("Provide root cause, containment, corrective action and preventive action.");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("normal");
  const [responseValues, setResponseValues] = useState<Record<string,string>>({});
  const canManage = ["owner","admin","quality_manager"].includes(role);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const load = useCallback(async () => {
    const [s, a] = await Promise.all([
      fetch(`/api/organizations/${organizationId}/suppliers?limit=100`, { headers }),
      fetch(`/api/organizations/${organizationId}/supplier-corrective-actions?limit=100`, { headers }),
    ]);
    const sd = await s.json(); const ad = await a.json();
    if (!s.ok) throw new Error(sd.error?.message ?? "Could not load suppliers");
    if (!a.ok) throw new Error(ad.error?.message ?? "Could not load supplier actions");
    setSuppliers(sd.items ?? []); setItems(ad.items ?? []);
    if (!supplierId && sd.items?.length) setSupplierId(sd.items[0]._id);
  }, [organizationId, token, supplierId]);
  useEffect(() => { load().catch(e => setError(e instanceof Error ? e.message : "Could not load supplier actions")); }, [load]);
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const r = await fetch(`/api/organizations/${organizationId}/supplier-corrective-actions`, { method:"POST", headers, body:JSON.stringify({ supplierId, reference, title, problemStatement, requestedResponse, priority, dueDate:new Date(dueDate+"T23:59:59.999Z").toISOString() }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error?.message ?? d.error?.code ?? "Could not create action");
      setNotice("Supplier corrective action created as a draft."); setReference(""); setTitle(""); setProblemStatement(""); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Could not create action"); } finally { setBusy(false); }
  }
  async function transition(item: Action, status: string, extra: Record<string,unknown> = {}) {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await fetch(`/api/organizations/${organizationId}/supplier-corrective-actions/${item._id}/status`, { method:"PATCH", headers, body:JSON.stringify({status,...extra}) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error?.message ?? d.error?.code ?? "Could not update action");
      setNotice(`${item.reference} updated to ${d.item.status.replaceAll("_"," ")}.`); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Could not update action"); } finally { setBusy(false); }
  }
  return <section className="scar-panel">
    <div className="scorecard-heading"><div><div className="card-heading"><ClipboardCheck size={18}/> Supplier corrective action requests <span className="count-pill">{items.length} records</span></div><p className="muted">Track supplier responses, review decisions and effectiveness verification. Supplier access portals and file uploads are not part of this workflow.</p></div><button className="icon-button" aria-label="Refresh supplier actions" onClick={() => load().catch(e => setError(e.message))}><RefreshCw size={15}/></button></div>
    {canManage && <form className="workspace-card scar-form" onSubmit={create}>
      <div className="scar-fields">
        <label>Supplier<select required value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">Select supplier</option>{suppliers.map(s=><option key={s._id} value={s._id}>{s.code} — {s.name}</option>)}</select></label>
        <label>Reference<input required minLength={3} maxLength={40} value={reference} onChange={e=>setReference(e.target.value)} placeholder="SCAR-2026-001"/></label>
        <label>Due date<input required type="date" min={new Date().toISOString().slice(0,10)} value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
        <label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option></select></label>
        <label className="scar-wide">Title<input required minLength={3} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Repeated dimensional non-conformance"/></label>
        <label className="scar-wide">Problem statement<textarea required minLength={10} value={problemStatement} onChange={e=>setProblemStatement(e.target.value)} placeholder="Describe the observed supplier quality issue"/></label>
        <label className="scar-wide">Requested response<textarea required minLength={10} value={requestedResponse} onChange={e=>setRequestedResponse(e.target.value)}/></label>
        <button className="primary-button" disabled={busy || !supplierId}>Create draft request</button>
      </div>
    </form>}
    {error && <p className="feedback error">{error}</p>}{notice && <p className="feedback success">{notice}</p>}
    <div className="scar-list">{items.map(item=>{
      const supplier = typeof item.supplierId==="string" ? suppliers.find(s=>s._id===item.supplierId) : item.supplierId;
      const value = (key:string) => responseValues[`${item._id}:${key}`] ?? "";
      const set = (key:string,v:string) => setResponseValues(old=>({...old,[`${item._id}:${key}`]:v}));
      return <article className="scar-card" key={item._id}>
        <div className="scar-card-top"><div><span className="scorecard-supplier-code">{item.reference} · {supplier?.code ?? "SUPPLIER"}</span><h3>{item.title}</h3><p>{supplier?.name ?? "Supplier"} · Due {new Date(item.dueDate).toLocaleDateString()}</p></div><span className={`scar-status scar-${item.status}`}>{item.status.replaceAll("_"," ")}</span></div>
        <p className="scar-problem">{item.problemStatement}</p>\n        {item.sourceAuditId && <p className="scar-meta">Audit finding: {typeof item.sourceAuditId === "string" ? item.sourceAuditId : item.sourceAuditId.reference} · {item.sourceFindingKey}</p>}
        {item.supplierResponse && <div className="scar-response"><strong>Supplier response</strong><p>Root cause: {item.supplierResponse.rootCause}</p><p>Containment: {item.supplierResponse.containment}</p><p>Corrective: {item.supplierResponse.correctiveAction}</p><p>Preventive: {item.supplierResponse.preventiveAction}</p></div>}
        {item.status==="issued" && canManage && <div className="scar-response-form"><strong>Record supplier response</strong>{(["rootCause","containment","correctiveAction","preventiveAction"] as const).map(k=><label key={k}>{k.replace(/([A-Z])/g," $1")}<textarea value={value(k)} onChange={e=>set(k,e.target.value)}/></label>)}<button className="primary-button" disabled={busy} onClick={()=>transition(item,"response_received",{response:{rootCause:value("rootCause"),containment:value("containment"),correctiveAction:value("correctiveAction"),preventiveAction:value("preventiveAction")}})}>Save response</button></div>}
        {canManage && <div className="scar-actions">
          {item.status==="draft" && <button disabled={busy} onClick={()=>transition(item,"issued")}>Issue request</button>}
          {item.status==="response_received" && <button disabled={busy} onClick={()=>transition(item,"under_review")}>Start review</button>}
          {item.status==="under_review" && <><button disabled={busy} onClick={()=>transition(item,"accepted",{decision:"accepted",notes:"Supplier response accepted for verification."})}>Accept response</button><button disabled={busy} onClick={()=>transition(item,"issued",{decision:"rejected",notes:"Response requires revision."})}>Request revision</button></>}
          {item.status==="accepted" && <><button disabled={busy} onClick={()=>transition(item,"verified",{verificationResult:"effective",notes:"Effectiveness verified by quality team."})}>Verify effective</button><button disabled={busy} onClick={()=>transition(item,"verified",{verificationResult:"ineffective",notes:"Effectiveness criteria not met; further action required."})}>Verify ineffective</button></>}
          {item.status==="verified" && item.verification?.result==="effective" && <button disabled={busy} onClick={()=>transition(item,"closed")}>Close action</button>}
        </div>}
        {item.review?.notes && <p className="scar-meta">Review: {item.review.decision} — {item.review.notes}</p>}
        {item.verification?.notes && <p className="scar-meta">Verification: {item.verification.result} — {item.verification.notes}</p>}
      </article>;
    })}{items.length===0&&<div className="scorecard-empty"><ClipboardCheck size={24}/><strong>No supplier corrective actions yet.</strong><span>Create a draft request to start a traceable supplier response cycle.</span></div>}</div>
  </section>;
}
