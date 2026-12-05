import { Activity, ClipboardCheck, SearchCheck, ShieldCheck, Factory, FileCheck2 } from "lucide-react";
const modules = [
  { title: "Inspection planning", detail: "Standardize incoming, in-process, and final quality checks.", icon: ClipboardCheck },
  { title: "Non-conformance control", detail: "Capture defects, contain affected lots, and preserve traceability.", icon: SearchCheck },
  { title: "Corrective action", detail: "Coordinate root-cause reviews and preventive follow-through.", icon: ShieldCheck },
];
export default function App() {
  return <main className="shell">
    <header className="topbar"><a className="brand" href="/"><span className="brand-mark">Q</span> QualityLoop</a><span className="environment"><span /> PLATFORM FOUNDATION</span></header>
    <section className="hero"><div className="eyebrow"><Factory size={15} /> MANUFACTURING QUALITY OPERATIONS</div><h1>Quality in every step.<br /><span>Confidence in every batch.</span></h1><p className="intro">A connected quality workspace for manufacturing teams to standardize inspections, trace non-conformances, coordinate corrective actions, and maintain evidence across production sites and suppliers.</p><div className="hero-actions"><span className="status-dot" /> Quality platform foundation initialized</div></section>
    <section className="module-grid" aria-label="Platform modules">{modules.map(({ title, detail, icon: Icon }, index) => <article className="module-card" key={title}><div className="module-icon"><Icon size={20} /></div><span className="module-number">0{index + 1}</span><h2>{title}</h2><p>{detail}</p></article>)}</section>
    <section className="principle"><div className="principle-icon"><FileCheck2 size={20} /></div><div><strong>Traceable by design</strong><p>Quality decisions, evidence, and corrective actions will be connected through auditable workflows as the platform capabilities are delivered.</p></div></section>
    <footer><span>QualityLoop</span><span>Manufacturing quality platform · Foundation milestone</span></footer>
  </main>;
}
