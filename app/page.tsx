"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { CATEGORIES } from "../lib/triage";
import { RoutingDemo } from "./routing-demo";
import { DevOps } from "./devops";

type Complaint = { id: string; title: string; description: string; address: string; borough: string; category: string; suggestedCategory: string; confidence: number; modelVersion: string; status: string; duplicateOf: string | null; createdAt: string };
const boroughs = ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"];
const statusLabel: Record<string, string> = { new: "New", review: "Needs review", progress: "In progress", resolved: "Resolved" };
const demos = [
  { title: "Large pothole near bus stop", description: "A deep pothole is damaging cars and blocking cyclists near the bus stop on 5th Avenue.", address: "125 5th Avenue", borough: "Manhattan" },
  { title: "Overflowing trash bins", description: "Trash and litter have been piling up around the public bins for three days.", address: "410 Atlantic Avenue", borough: "Brooklyn" },
  { title: "Streetlight out on corner", description: "The streetlight is out and the intersection is very dark after sunset.", address: "82-10 Roosevelt Avenue", borough: "Queens" },
  { title: "Water leak by sidewalk", description: "Water is leaking from a pipe and flooding the sidewalk outside the building.", address: "235 Grand Concourse", borough: "Bronx" },
  { title: "Loud construction overnight", description: "Construction noise has continued late into the night for the past week.", address: "18 Richmond Terrace", borough: "Staten Island" },
];

function when(date: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(date)); }

export default function Home() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const details = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (showForm && !element?.open) element?.showModal();
    if (!showForm && element?.open) element.close();
  }, [showForm]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

    const targets = document.querySelectorAll<HTMLElement>(".stats, .workspace > .panel, .model-lab, .devops");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
        } else {
          entry.target.classList.toggle("reveal-from-top", entry.boundingClientRect.bottom <= 0);
          entry.target.classList.remove("is-visible");
        }
      });
    }, { threshold: 0 });

    targets.forEach((target) => {
      target.classList.add("scroll-reveal");
      observer.observe(target);
    });
    document.documentElement.classList.add("reveal-enabled");

    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("reveal-enabled");
    };
  }, []);
  const [form, setForm] = useState({ title: "", description: "", address: "", borough: "Manhattan" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await fetch("/api/complaints", { cache: "no-store" });
    const data = await response.json() as { error?: string; complaints?: Complaint[] };
    if (!response.ok || !Array.isArray(data.complaints)) throw new Error(data.error ?? "Could not load reports");
    const rows = data.complaints;
    setComplaints(rows);
    setSelectedId((current) => current && rows.some((item) => item.id === current) ? current : rows[0]?.id ?? null);
    setError("");
  }
  useEffect(() => {
    async function initialize() {
      try { await load(); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load reports"); }
      finally { setLoading(false); }
    }
    void initialize();
  }, []);

  const visible = useMemo(() => complaints.filter((item) =>
    (statusFilter === "all" || item.status === statusFilter) &&
    `${item.title} ${item.address} ${item.borough} ${item.category}`.toLowerCase().includes(search.toLowerCase())
  ), [complaints, search, statusFilter]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const needsReview = complaints.filter((item) => item.status === "review").length;
  const active = complaints.filter((item) => item.status === "progress").length;
  const resolved = complaints.filter((item) => item.status === "resolved").length;

  async function create(payload: typeof form) {
    const response = await fetch("/api/complaints", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json() as { error?: string; complaint: Complaint };
    if (!response.ok) throw new Error(data.error ?? "Could not submit report");
    return data.complaint as Complaint;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const item = await create(form);
      setComplaints((current) => [item, ...current].slice(0, 200));
      setSearch("");
      setStatusFilter("all");
      setSelectedId(item.id);
      setShowForm(false);
      setForm({ title: "", description: "", address: "", borough: "Manhattan" });
      setNotice("Report submitted and triaged.");
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit report"); }
    finally { setBusy(false); }
  }
  async function seed() {
    setBusy(true); setError(""); setNotice("");
    try {
      for (const item of demos) {
        const complaint = await create(item);
        setComplaints((current) => [complaint, ...current].slice(0, 200));
        setSelectedId((current) => current ?? complaint.id);
      }
      setNotice("Five sample reports added. You can now review the queue.");
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add sample reports"); }
    finally { setBusy(false); }
  }
  async function update(patch: { status?: string; category?: string }) {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/complaints", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected.id, status: patch.status ?? selected.status, category: patch.category ?? selected.category }) });
      const data = await response.json() as { error?: string; complaint: Complaint };
      if (!response.ok) throw new Error(data.error ?? "Could not update report");
      setComplaints((current) => current.map((item) => item.id === data.complaint.id ? data.complaint : item));
      setNotice("Report updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update report"); }
    finally { setBusy(false); }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#overview">
        <Image src="/civic-signal.png" width={48} height={48} alt="" />
        <span>Civic Signal</span>
      </a>
      <nav aria-label="Workspace navigation">
        <div className="side-label">Workspace</div>
        <a className="nav-item nav-overview" href="#overview"><span aria-hidden="true">▦</span> Overview</a>
        <a className="nav-item nav-queue" href="#queue"><span aria-hidden="true">▤</span> Reports</a>
        <a className="nav-item nav-model" href="#model"><span aria-hidden="true">◇</span> Model</a>
        <a className="nav-item nav-devops" href="#devops"><span aria-hidden="true">⌘</span> DevOps</a>
      </nav>
      <div className="sidebar-bottom"><span className="region-mark" aria-hidden="true">◎</span><div><strong>New York City</strong><br />311 service desk</div></div>
    </aside>
    <main className="main" id="overview">
      <header className="topbar">
        <div className="topbar-left"><strong>City operations</strong><span aria-hidden="true">/</span><span>Service requests</span></div>
        <div className="topbar-right"><span className="avatar" aria-hidden="true">CS</span><span>Staff workspace</span></div>
      </header>
      <div className="content">
        <section className="heading-row" aria-labelledby="dashboard-title">
          <div className="hero-backdrop" aria-hidden="true">SIGNAL</div>
          <div className="hero-content">
            <div className="hero-label"><span aria-hidden="true" /> A CLEARER VIEW OF THE CITY</div>
            <h1 id="dashboard-title">Every report<br /><em>moves the city</em><br />forward.</h1>
            <p className="subtitle">See what needs attention. Route complaints with trained ML, review the details, and keep every issue moving.</p>
            <div className="hero-actions"><a className="hero-primary" href="#queue">Explore reports <span aria-hidden="true">↗</span></a><a className="hero-secondary" href="#model">See how routing works <span aria-hidden="true">→</span></a></div>
            <div className="hero-footnote"><span className="hero-footline" /> NEW YORK CITY / SERVICE REQUESTS</div>
          </div>
          <div className="hero-scene" aria-hidden="true">
            <div className="scene-aura" />
            <div className="scene-orbit orbit-one" /><div className="scene-orbit orbit-two" />
            <div className="scene-floor">
              <div className="scene-street street-one" /><div className="scene-street street-two" />
              <div className="scene-building building-one" /><div className="scene-building building-two" />
              <div className="scene-building building-three" /><div className="scene-building building-four" />
              <div className="scene-building building-five" /><div className="scene-building building-six" />
            </div>
            <div className="scene-pin"><span>!</span></div>
            <div className="scene-card card-road"><span className="scene-card-icon">▰</span><span>ROAD CONDITION<small>Priority routing</small></span><b>01</b></div>
            <div className="scene-card card-water"><span className="scene-card-icon">◈</span><span>WATER & SEWER<small>Needs review</small></span><b>02</b></div>
            <div className="scene-caption">CITY SYSTEM / LIVE TRIAGE</div>
          </div>
          <div className="hero-bottom" aria-hidden="true"><span>01 / 04</span><span>SCROLL TO EXPLORE ↓</span></div>
        </section>
        {notice && <div className="notice" role="status">{notice} <button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
        {error && !showForm && <p className="error" role="alert">{error}</p>}
        <section className="stats" aria-label="Filter reports by status">
          {[
            { key: "all", label: "Total reports", value: complaints.length, icon: "▤" },
            { key: "review", label: "Needs review", value: needsReview, icon: "◇" },
            { key: "progress", label: "In progress", value: active, icon: "◷" },
            { key: "resolved", label: "Resolved", value: resolved, icon: "✓" },
          ].map(({ key, label, value, icon }) => (
            <button key={key} type="button" className={`stat stat-${key}`} aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}>
              <span className="stat-label">{label}</span>
              <span className="stat-number">{loading ? "—" : value}</span>
              <span className="stat-icon" aria-hidden="true">{icon}</span>
            </button>
          ))}
        </section>
        <div className="workspace">
          <section className="panel" id="queue" aria-label="Report queue" aria-busy={loading}><div className="panel-header queue-header"><div><div className="queue-title-row"><h2 className="panel-title">Incoming reports</h2><span className="count">{visible.length} {visible.length === 1 ? "report" : "reports"}</span></div><p className="panel-description">Review routing suggestions and status.</p></div><button type="button" className="primary-btn queue-new-button" disabled={busy} onClick={() => { setError(""); setShowForm(true); }}>＋ New report</button></div>
            <div className="queue-controls"><input aria-label="Search reports" placeholder="Search reports or locations" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="new">New</option><option value="review">Needs review</option><option value="progress">In progress</option><option value="resolved">Resolved</option></select></div>
            {visible.length ? visible.map((item) => <button key={item.id} className={`complaint-row ${selected?.id === item.id ? "selected" : ""}`} aria-pressed={selected?.id === item.id} onClick={() => {
              setSelectedId(item.id);
              if (window.matchMedia("(max-width: 960px)").matches) details.current?.focus();
            }}><span className="row-icon">{item.category === "Roads" ? "▰" : item.category === "Water" ? "◈" : item.category === "Noise" ? "◉" : "◇"}</span><span><span className="row-title">{item.title}</span><span className="row-meta">{item.address} · {item.borough}</span><span className="row-tags"><span className="badge category">{item.category}</span><span className={`badge ${item.status}`}>{statusLabel[item.status]}</span>{item.duplicateOf && <span className="badge duplicate">Possible duplicate</span>}</span></span><span className="row-time">{when(item.createdAt)}</span></button>) : loading ? <div className="empty" role="status">Loading reports…</div> : <div className="empty"><div className="empty-icon" aria-hidden="true">▤</div><strong>{complaints.length ? "No matching reports" : "No reports yet"}</strong><span>{complaints.length ? "Try another search or status." : "Submit a report or load sample reports to explore the workflow."}</span>{!complaints.length && !error && <div className="empty-action"><button className="secondary-btn" disabled={busy} onClick={seed}>Load sample reports</button></div>}</div>}
          </section>
          <section className="panel" ref={details} tabIndex={-1} aria-label="Report details"><div className="panel-header"><div><h2 className="panel-title">Report details</h2><p className="panel-description">Decision support for staff</p></div></div>
            {selected ? <div className="detail-content"><span className="eyebrow">Report {selected.id.slice(0, 8)}</span><h2 className="detail-title">{selected.title}</h2><span className={`badge ${selected.status}`}>{statusLabel[selected.status]}</span><p className="detail-text">{selected.description}</p><div className="detail-grid"><div className="detail-field"><span className="eyebrow">Location</span><strong>{selected.address}<br />{selected.borough}</strong></div><div className="detail-field"><span className="eyebrow">Submitted</span><strong>{when(selected.createdAt)}</strong></div></div><div className="suggestion"><span className="eyebrow">Suggested routing · {selected.modelVersion === "keyword-rules" ? "original rules" : selected.modelVersion === "keyword-fallback" ? "keyword fallback" : "trained model"}</span><strong>{selected.suggestedCategory}</strong><p>{selected.confidence}% routing score. Confirm the category before dispatch.{selected.duplicateOf && <> Possible duplicate of report {selected.duplicateOf.slice(0, 8)}.</>}</p></div><div className="edit-section"><label htmlFor="category">Assigned category</label><select id="category" value={selected.category} disabled={busy} onChange={(event) => void update({ category: event.target.value })}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></div><div className="detail-actions"><button type="button" className="secondary-btn" disabled={busy || selected.status === "review"} onClick={() => void update({ status: "review" })}>Move to review</button><button type="button" className="secondary-btn" disabled={busy || selected.status === "progress"} onClick={() => void update({ status: "progress" })}>Start progress</button><button type="button" className="primary-btn" disabled={busy || selected.status === "resolved"} onClick={() => void update({ status: "resolved" })}>Mark resolved</button></div></div> : <div className="empty"><strong>Select a report</strong><span>Details and routing suggestions appear here.</span></div>}
          </section>
        </div>
        <RoutingDemo />
        <DevOps />
      </div>
    </main>
    <dialog ref={dialog} className="modal" aria-labelledby="form-title" onClose={() => setShowForm(false)} onCancel={(event) => { if (busy) event.preventDefault(); }}><div className="modal-head"><div><h2 id="form-title">New service report</h2><p>Describe the issue so it can be routed to the right team.</p></div><button className="close-btn" aria-label="Close form" disabled={busy} onClick={() => setShowForm(false)}>×</button></div><form className="form-body" onSubmit={submit}><div><label htmlFor="title">Issue title</label><input id="title" autoFocus required minLength={5} maxLength={120} placeholder="e.g. Pothole near crosswalk" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></div><div><label htmlFor="description">Description</label><textarea id="description" required minLength={10} maxLength={2000} placeholder="What happened? Include details that will help a city team locate and assess the issue." value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div><div className="form-row"><div><label htmlFor="address">Street address</label><input id="address" required minLength={5} maxLength={200} placeholder="e.g. 125 5th Avenue" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></div><div><label htmlFor="borough">Borough</label><select id="borough" value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{boroughs.map((borough) => <option key={borough}>{borough}</option>)}</select></div></div>{error && <p className="error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="secondary-btn" disabled={busy} onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="primary-btn" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button></div></form></dialog>
  </div>;
}
