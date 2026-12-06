import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Award, RefreshCw, Sparkles } from "lucide-react";
type Supplier = { _id: string; code: string; name: string; status: string };
type Scorecard = { _id: string; supplierId: Supplier | string; periodStart: string; periodEnd: string; score: number; rating: string; methodologyVersion: string; metrics: { inspections: number; passedInspections: number; failedInspections: number; criticalNonConformances: number; majorNonConformances: number; minorNonConformances: number; firstPassRate: number; weightedNonConformanceBurden: number } };
type Props = { organizationId: string; token: string; role: string };
function dateValue(date: Date) { return date.toISOString().slice(0, 10); }
export default function SupplierScorecardsPanel({ organizationId, token, role }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<Scorecard[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [periodStart, setPeriodStart] = useState(dateValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [periodEnd, setPeriodEnd] = useState(dateValue(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canManage = ["owner", "admin", "quality_manager"].includes(role);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const load = useCallback(async () => {
    const [supplierResponse, scorecardResponse] = await Promise.all([
      fetch(`/api/organizations/${organizationId}/suppliers?limit=100`, { headers }),
      fetch(`/api/organizations/${organizationId}/supplier-scorecards?limit=100`, { headers }),
    ]);
    const supplierData = await supplierResponse.json();
    const scorecardData = await scorecardResponse.json();
    if (!supplierResponse.ok) throw new Error(supplierData.error?.message ?? supplierData.error?.code ?? "Could not load suppliers");
    if (!scorecardResponse.ok) throw new Error(scorecardData.error?.message ?? scorecardData.error?.code ?? "Could not load scorecards");
    setSuppliers(supplierData.items ?? []);
    setItems(scorecardData.items ?? []);
    if (!supplierId && supplierData.items?.length) setSupplierId(supplierData.items[0]._id);
  }, [organizationId, token]);
  useEffect(() => { load().catch(e => setError(e instanceof Error ? e.message : "Could not load supplier performance")); }, [load]);
  async function generate(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/organizations/${organizationId}/supplier-scorecards`, { method: "POST", headers, body: JSON.stringify({ supplierId, periodStart: new Date(periodStart + "T00:00:00.000Z").toISOString(), periodEnd: new Date(periodEnd + "T23:59:59.999Z").toISOString() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message ?? data.error?.code ?? "Could not generate scorecard");
      setNotice(`Scorecard generated: ${data.item.score}/100 (${data.item.rating}).`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not generate scorecard"); }
    finally { setBusy(false); }
  }
  return <section className="scorecard-panel">
    <div className="scorecard-heading"><div><div className="card-heading"><Award size={18}/> Supplier quality scorecards <span className="count-pill">{items.length} snapshots</span></div><p className="muted">Compare supplier performance using submitted inspection outcomes and severity-weighted non-conformance records.</p></div><button className="icon-button" aria-label="Refresh supplier scorecards" onClick={() => load().catch(e => setError(e.message))}><RefreshCw size={15}/></button></div>
    {canManage && <form className="scorecard-form workspace-card" onSubmit={generate}><div className="scorecard-fields"><label>Supplier<select required value={supplierId} onChange={e => setSupplierId(e.target.value)}><option value="">Select supplier</option>{suppliers.filter(s => s.status !== "inactive").map(s => <option key={s._id} value={s._id}>{s.code} — {s.name}</option>)}</select></label><label>Period start<input required type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)}/></label><label>Period end<input required type="date" min={periodStart} value={periodEnd} onChange={e => setPeriodEnd(e.target.value)}/></label><button className="primary-button" disabled={busy || !supplierId}>{busy?"Calculating…":"Generate scorecard"}</button></div><p className="scorecard-method"><Sparkles size={13}/> Method v1: 70% first-pass inspection rate + 30% normalized non-conformance burden (critical ×5, major ×3, minor ×1). Periods without submitted inspections are not scored.</p></form>}
    {error && <p className="feedback error">{error}</p>}{notice && <p className="feedback success">{notice}</p>}
    <div className="scorecard-grid">{items.map(item => { const supplier = typeof item.supplierId === "string" ? suppliers.find(s => s._id === item.supplierId) : item.supplierId; return <article className="scorecard-card" key={item._id}><div className="scorecard-top"><div><span className="scorecard-supplier-code">{supplier?.code ?? "SUPPLIER"}</span><h3>{supplier?.name ?? "Supplier"}</h3></div><span className={`score-rating rating-${item.rating}`}>{item.rating}</span></div><div className="scorecard-score"><strong>{item.score}</strong><span>/100</span><div className="score-track"><span style={{width:`${item.score}%`}}/></div></div><p className="scorecard-period">{new Date(item.periodStart).toLocaleDateString()} — {new Date(item.periodEnd).toLocaleDateString()}</p><div className="scorecard-metrics"><div><strong>{item.metrics.inspections}</strong><span>Inspections</span></div><div><strong>{item.metrics.firstPassRate.toFixed(1)}%</strong><span>First-pass rate</span></div><div><strong>{item.metrics.criticalNonConformances + item.metrics.majorNonConformances + item.metrics.minorNonConformances}</strong><span>Non-conformances</span></div></div><p className="scorecard-breakdown">Pass {item.metrics.passedInspections} · Fail {item.metrics.failedInspections} · Critical {item.metrics.criticalNonConformances} · Major {item.metrics.majorNonConformances} · Minor {item.metrics.minorNonConformances}</p><span className="scorecard-version">{item.methodologyVersion}</span></article>; })}{items.length===0&&<div className="scorecard-empty"><Award size={25}/><strong>No supplier scorecards yet.</strong><span>Generate a scorecard for a period containing submitted supplier inspections.</span></div>}</div>
    <p className="scorecard-disclaimer">Scores are deterministic snapshots of available QualityLoop records, not a certification, financial rating or substitute for supplier audits. Delivery, cost and external certification performance are not included because those data sources are not connected.</p>
  </section>;
}
