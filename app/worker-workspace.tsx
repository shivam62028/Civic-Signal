"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CATEGORIES, duplicateScore, reviewReasons } from "../lib/triage";
import { RoutingDemo } from "./routing-demo";
import { DevOps } from "./devops";
import { QueueInsights } from "./queue-insights";
import { CityMap } from "./city-map";
import type { LocationCheck } from "../lib/location-check";

type Complaint = { id: string; title: string; description: string; address: string; borough: string; latitude: number | null; longitude: number | null; locationStatus: string | null; category: string; suggestedCategory: string; confidence: number; modelVersion: string; status: string; duplicateOf: string | null; dueAt?: string | null; escalatedAt?: string | null; hasEvidence?: number; categoryReviewedAt?: string | null; createdAt: string; updatedAt: string };
type ReportInput = Pick<Complaint, "title" | "description" | "address" | "borough">;
const boroughs = ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"];
const statusLabel: Record<string, string> = { new: "New", review: "Needs review", progress: "In progress", resolved: "Resolved" };
const demos = [
  { title: "Pothole", description: "Pothole near the bus stop.", address: "125 5th Avenue", borough: "Manhattan" },
  { title: "Overflowing trash bins", description: "Trash and litter have been piling up around the public bins for three days.", address: "410 Atlantic Avenue", borough: "Brooklyn" },
  { title: "Street light out", description: "Street light out at the intersection.", address: "82-10 Roosevelt Avenue", borough: "Queens" },
  { title: "Water leak", description: "Water leak from the curb.", address: "235 Grand Concourse", borough: "Bronx" },
  { title: "Loud construction overnight", description: "Construction noise has continued late into the night for the past week.", address: "18 Richmond Terrace", borough: "Staten Island" },
];

function when(date: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(date)); }

async function inspectLocation(input: ReportInput) {
  const params = new URLSearchParams({ address: input.address.trim(), borough: input.borough, issue: `${input.title} ${input.description}` });
  const response = await fetch(`/api/location-check?${params}`);
  const data = await response.json() as LocationCheck & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Map check failed.");
  return data;
}

async function createDemoReport(input: ReportInput, reports: Complaint[], location?: LocationCheck): Promise<Complaint> {
  const response = await fetch("/api/routing-preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: `${input.title} ${input.description}` }),
  });
  if (!response.ok) throw new Error("Could not score the demo report. Try again.");
  const { routing } = await response.json() as {
    routing: { category: string; confidence: number; modelVersion: string };
  };
  const match = reports.map((report) => ({ report, score: duplicateScore(input, report) }))
    .sort((a, b) => b.score - a.score)[0];
  const duplicateOf = match && match.score >= 0.65 ? match.report.id : null;
  const now = new Date().toISOString();
  return {
    ...input, id: crypto.randomUUID(), latitude: location?.latitude ?? null, longitude: location?.longitude ?? null,
    locationStatus: location?.status ?? null, category: routing.category, suggestedCategory: routing.category,
    confidence: routing.confidence, modelVersion: routing.modelVersion, duplicateOf,
    status: reviewReasons(routing, duplicateOf).length ? "review" : "new",
    createdAt: now, updatedAt: now,
  };
}

export default function Home({ username, role }: { username: string; role: "worker" | "admin" }) {
  const router = useRouter();
  const [liveReports, setLiveReports] = useState<Complaint[]>([]);
  const [demoReports, setDemoReports] = useState<Complaint[] | null>(null);
  const inDemo = demoReports !== null;
  const complaints = demoReports ?? liveReports;
  const [demoStarting, setDemoStarting] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [boroughFilter, setBoroughFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [queueSort, setQueueSort] = useState("recent");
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

    const targets = document.querySelectorAll<HTMLElement>(".stats, .workspace > .panel, .queue-insights, .model-lab, .devops");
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
  const [mapCheck, setMapCheck] = useState<LocationCheck | null>(null);
  const [formCheck, setFormCheck] = useState<LocationCheck | null>(null);
  const [checkedKey, setCheckedKey] = useState("");
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [mapError, setMapError] = useState("");

  function locationKey(input: typeof form) { return `${input.address.trim()}|${input.borough}|${input.title.trim()}|${input.description.trim()}`; }
  async function checkFormLocation() {
    setCheckingLocation(true); setMapError(""); setFormCheck(null);
    try {
      const result = await inspectLocation(form);
      setFormCheck(result); setMapCheck(result); setCheckedKey(locationKey(form));
    } catch (cause) { setMapError(cause instanceof Error ? cause.message : "Map check failed."); }
    finally { setCheckingLocation(false); }
  }

  useEffect(() => {
    void inspectLocation({ address: "125 5th Avenue", borough: "Manhattan", title: "Blocked storm drain", description: "Storm drain near the curb" })
      .then(setMapCheck).catch(() => setMapError("Sample asset layer is temporarily unavailable."));
  }, []);

  async function load() {
    const response = await fetch("/api/complaints", { cache: "no-store" });
    const data = await response.json() as { error?: string; complaints?: Complaint[] };
    if (!response.ok || !Array.isArray(data.complaints)) throw new Error(data.error ?? "Could not load reports");
    const rows = data.complaints;
    setLiveReports(rows);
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
    (boroughFilter === "all" || item.borough === boroughFilter) &&
    (categoryFilter === "all" || item.category === categoryFilter) &&
    `${item.title} ${item.address} ${item.borough} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a, b) => queueSort === "review"
    ? Number(b.status === "review") - Number(a.status === "review") || a.confidence - b.confidence
    : b.createdAt.localeCompare(a.createdAt)), [complaints, search, statusFilter, boroughFilter, categoryFilter, queueSort]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const selectedReportId = selected?.id;
  const selectedUpdatedAt = selected?.updatedAt;
  const [auditEvents, setAuditEvents] = useState<Array<{ actor: string; action: string; details: Record<string, unknown>; created_at: string }>>([]);
  useEffect(() => {
    if (!selectedReportId || inDemo) return;
    let active = true;
    void fetch(`/api/complaints/${selectedReportId}/audit`, { cache: "no-store" }).then((response) => response.json() as Promise<{ events?: typeof auditEvents }>).then((data) => { if (active) setAuditEvents(data.events ?? []); }).catch(() => { if (active) setAuditEvents([]); });
    return () => { active = false; };
  }, [selectedReportId, selectedUpdatedAt, inDemo]);
  const duplicate = complaints.find((item) => item.id === selected?.duplicateOf);
  const intakeReasons = selected ? reviewReasons({
    category: selected.suggestedCategory, confidence: selected.confidence, modelVersion: selected.modelVersion,
  }, selected.duplicateOf) : [];
  const needsReview = complaints.filter((item) => item.status === "review").length;
  const active = complaints.filter((item) => item.status === "progress").length;
  const resolved = complaints.filter((item) => item.status === "resolved").length;

  function resetQueue() {
    setSearch("");
    setStatusFilter("all");
    setBoroughFilter("all");
    setCategoryFilter("all");
    setQueueSort("recent");
    setSelectedId(null);
    setNotice("");
  }

  async function startDemo() {
    setDemoStarting(true);
    setDemoError("");
    try {
      const originals = await Promise.all(demos.map(async (input) => createDemoReport(input, [], await inspectLocation({ ...input }))));
      const duplicate = await createDemoReport(demos[0], originals, { status: originals[0].locationStatus as LocationCheck["status"], latitude: originals[0].latitude, longitude: originals[0].longitude, addressLabel: null, assetType: null, assets: [], message: "Demo report location" });
      const scenarios = originals.map((item, index) => ({
        ...item, status: index === 1 ? "progress" : index === 2 ? "resolved" : item.status,
      }));
      resetQueue();
      setDemoReports([duplicate, ...scenarios]);
      setSelectedId(duplicate.id);
      window.location.hash = "queue";
    } catch (cause) {
      setDemoError(cause instanceof Error ? cause.message : "Could not start the demo.");
    } finally {
      setDemoStarting(false);
    }
  }

  function exitDemo() {
    setDemoReports(null);
    resetQueue();
    window.location.hash = "overview";
  }

  async function create(payload: typeof form) {
    const response = await fetch("/api/complaints", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json() as { error?: string; complaint: Complaint };
    if (!response.ok) throw new Error(data.error ?? "Could not submit report");
    return data.complaint as Complaint;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); if (!inDemo) setError(""); setDemoError(""); setNotice("");
    try {
      const input = { ...form, title: form.title.trim(), description: form.description.trim(), address: form.address.trim() };
      if (input.title.length < 5 || input.description.length < 10 || input.address.length < 5) {
        throw new Error("Enter at least 5 characters for the title and address, and 10 for the description.");
      }
      if (!formCheck || checkedKey !== locationKey(form)) throw new Error("Check this address on the map before submitting.");
      const item = demoReports ? await createDemoReport(input, demoReports, formCheck) : await create(input);
      if (inDemo) setDemoReports((current) => current ? [item, ...current] : current);
      else setLiveReports((current) => [item, ...current].slice(0, 200));
      resetQueue();
      setSelectedId(item.id);
      setShowForm(false);
      setForm({ title: "", description: "", address: "", borough: "Manhattan" });
      setFormCheck(null); setCheckedKey("");
      setNotice("Report submitted and triaged.");
    }
    catch (cause) { (inDemo ? setDemoError : setError)(cause instanceof Error ? cause.message : "Could not submit report"); }
    finally { setBusy(false); }
  }
  async function update(patch: { status?: string; category?: string; confirmCategory?: boolean }) {
    if (!selected) return;
    if (inDemo) {
      setDemoReports((current) => current?.map((item) => item.id === selected.id
        ? { ...item, ...patch, categoryReviewedAt: patch.confirmCategory || patch.category ? new Date().toISOString() : item.categoryReviewedAt, updatedAt: new Date().toISOString() } : item) ?? null);
      setNotice("Demo report updated.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/complaints", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected.id, status: patch.status ?? selected.status, category: patch.category ?? selected.category, confirmCategory: patch.confirmCategory }) });
      const data = await response.json() as { error?: string; complaint: Complaint };
      if (!response.ok) throw new Error(data.error ?? "Could not update report");
      setLiveReports((current) => current.map((item) => item.id === data.complaint.id ? data.complaint : item));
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
      <nav aria-label="Worker navigation">
        <div className="side-label">Workspace</div>
        <a className="nav-item nav-overview" href="#overview"><span aria-hidden="true">▦</span> Worker overview</a>
        <a className="nav-item nav-queue" href="#queue"><span aria-hidden="true">▤</span> Reports</a>
        <a className="nav-item nav-map" href="#city-map"><span aria-hidden="true">◎</span> City map</a>
        <a className="nav-item nav-model" href="#model"><span aria-hidden="true">◇</span> Model</a>
        <a className="nav-item nav-devops" href="#devops"><span aria-hidden="true">⌘</span> DevOps</a>
      </nav>
      <div className="sidebar-bottom"><span className="region-mark" aria-hidden="true">◎</span><div><strong>New York City</strong><br /><Link href="/">Resident portal ↗</Link></div></div>
    </aside>
    <main className="main" id="overview">
      <header className="topbar">
        <div className="topbar-left"><strong>Worker workspace</strong><span aria-hidden="true">/</span><span>Service requests</span></div>
        <div className="topbar-right"><span className="avatar" aria-hidden="true">CS</span><span>{inDemo ? "Demo workspace" : `${username} · ${role}`}</span><button type="button" className="worker-signout" onClick={async () => { await fetch("/api/worker/logout", { method: "POST" }); router.push("/worker/login"); router.refresh(); }}>Sign out</button></div>
      </header>
      <div className="content">
        <section className="map-section panel" id="city-map" aria-labelledby="city-map-title">
          <div className="map-intro"><div><span className="map-kicker">Geospatial triage · NYC open data</span><h2 id="city-map-title">See the place behind the report.</h2><p>Locate an address, inspect nearby public drainage assets, and explore mapped reports. An asset match is location evidence, not proof of the reported fault.</p></div><Link className="primary-btn" href="/">Open resident portal ↗</Link></div>
          <div className="map-layout"><div className="map-visual"><CityMap reports={complaints} check={mapCheck} selectedId={selected?.id ?? null} onSelect={(id) => { setSelectedId(id); window.location.hash = "queue"; }} /><div className="map-legend"><span><i className="legend-pin legend-address" /> Checked address</span><span><i className="legend-pin legend-asset" /> Catch basin</span><span><i className="legend-pin legend-report" /> Report</span></div></div><div className="map-inspector"><span className="map-overline">Location intelligence</span><h3>{mapCheck?.addressLabel ?? "125 5th Avenue, Manhattan"}</h3><p className="map-verdict">{mapCheck?.message ?? (mapError || "Loading NYC address and drainage data…")}</p><div className="map-facts"><div><strong>{mapCheck?.assets.length ?? "—"}</strong><span>Catch basins nearby</span></div><div><strong>120 m</strong><span>Search radius</span></div><div><strong>{complaints.filter((report) => report.latitude !== null).length}</strong><span>Located reports</span></div></div><p className="map-source">Sources: <a href="https://geosearch.planninglabs.nyc/docs/" target="_blank" rel="noreferrer">NYC Planning GeoSearch ↗</a> · <a href="https://data.cityofnewyork.us/Environment/NYCDEP-Citywide-Catch-Basins/2w2g-fk3i" target="_blank" rel="noreferrer">NYC DEP catch basins ↗</a>. Older reports without coordinates are listed in the queue.</p></div></div>
        </section>
        <section className="heading-row" aria-labelledby="dashboard-title">
          <div className="hero-backdrop" aria-hidden="true">SIGNAL</div>
          <div className="hero-content">
            <div className="hero-label"><span aria-hidden="true" /> A CLEARER VIEW OF THE CITY</div>
            <h1 id="dashboard-title">Every report<br /><em>moves the city</em><br />forward.</h1>
            <p className="subtitle">See what needs attention. Route complaints with trained ML, review the details, and keep every issue moving.</p>
            <div className="hero-actions">
              {inDemo ? <a className="hero-primary" href="#queue">Return to demo queue <span aria-hidden="true">↗</span></a> :
                <button type="button" className="hero-primary" disabled={busy || demoStarting} onClick={() => void startDemo()}>
                  {demoStarting ? "Preparing demo…" : "Launch interview demo"} <span aria-hidden="true">↗</span>
                </button>}
              <a className="hero-secondary" href="#model">See how routing works <span aria-hidden="true">→</span></a>
            </div>
            {demoError && !showForm && <p className="error" role="alert">{demoError}</p>}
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
        {inDemo && <section className="demo-banner" aria-label="Interview demo">
          <div><strong>Interview demo</strong><p>Sample reports run the live classifier. Your edits reset when you exit or reload.</p></div>
          <button type="button" className="secondary-btn" disabled={busy || showForm} onClick={exitDemo}>Exit demo</button>
        </section>}
        {notice && <div className="notice" role="status">{notice} <button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
        {!inDemo && error && !showForm && <p className="error" role="alert">{error}</p>}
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
          <section className="panel" id="queue" aria-label="Report queue" aria-busy={loading && !inDemo}><div className="panel-header queue-header"><div><div className="queue-title-row"><h2 className="panel-title">Incoming reports</h2><span className="count">{visible.length} {visible.length === 1 ? "report" : "reports"}</span></div><p className="panel-description">Review routing suggestions and status.</p></div><Link className="secondary-btn queue-new-button" href="/">Resident filing ↗</Link></div>
            <div className="queue-controls"><input aria-label="Search reports" placeholder="Search reports or locations" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="new">New</option><option value="review">Needs review</option><option value="progress">In progress</option><option value="resolved">Resolved</option></select></div>
            <div className="queue-facets">
              <select aria-label="Filter by borough" value={boroughFilter} onChange={(event) => setBoroughFilter(event.target.value)}>
                <option value="all">All boroughs</option>
                {boroughs.map((borough) => <option key={borough}>{borough}</option>)}
              </select>
              <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="all">All categories</option>
                {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              </select>
              <select aria-label="Sort reports" value={queueSort} onChange={(event) => setQueueSort(event.target.value)}>
                <option value="recent">Newest first</option>
                <option value="review">Review first</option>
              </select>
              {(statusFilter !== "all" || boroughFilter !== "all" || categoryFilter !== "all" || search) &&
                <button type="button" className="secondary-btn" onClick={resetQueue}>Clear filters</button>}
            </div>
            {visible.length ? visible.map((item) => <button key={item.id} className={`complaint-row ${selected?.id === item.id ? "selected" : ""}`} aria-pressed={selected?.id === item.id} onClick={() => {
              setSelectedId(item.id);
              if (window.matchMedia("(max-width: 960px)").matches) details.current?.focus();
            }}><span className="row-icon">{item.category === "Roads" ? "▰" : item.category === "Water" ? "◈" : item.category === "Noise" ? "◉" : "◇"}</span><span><span className="row-title">{item.title}</span><span className="row-meta">{item.address} · {item.borough}</span><span className="row-tags"><span className="badge category">{item.category}</span><span className={`badge ${item.status}`}>{statusLabel[item.status]}</span>{item.duplicateOf && <span className="badge duplicate">Possible duplicate</span>}</span></span><span className="row-time">{when(item.createdAt)}</span></button>) : loading && !inDemo ? <div className="empty" role="status">Loading reports…</div> : <div className="empty"><div className="empty-icon" aria-hidden="true">▤</div><strong>{complaints.length ? "No matching reports" : "No reports yet"}</strong><span>{complaints.length ? "Try another search or status." : "Residents file from the public portal. Launch the interview demo to explore sample work."}</span></div>}
          </section>
          <section className="panel" ref={details} tabIndex={-1} aria-label="Report details"><div className="panel-header"><div><h2 className="panel-title">Report details</h2><p className="panel-description">Decision support for staff</p></div></div>
            {selected ? <div className="detail-content"><span className="eyebrow">Report {selected.id.slice(0, 8)}</span><h2 className="detail-title">{selected.title}</h2><span className={`badge ${selected.status}`}>{statusLabel[selected.status]}</span><p className="detail-text">{selected.description}</p><div className="detail-grid"><div className="detail-field"><span className="eyebrow">Location</span><strong>{selected.address}<br />{selected.borough}</strong></div><div className="detail-field"><span className="eyebrow">Submitted</span><strong>{when(selected.createdAt)}</strong></div><div className="detail-field"><span className="eyebrow">Last updated</span><strong>{when(selected.updatedAt)}</strong></div></div><div className="report-operations"><strong>{selected.escalatedAt ? "SLA escalated" : selected.dueAt ? `SLA due ${when(selected.dueAt)}` : "SLA pending"}</strong>{selected.hasEvidence ? <a href={`/api/complaints/${selected.id}/evidence`} target="_blank" rel="noreferrer">View photo evidence ↗</a> : <span>No photo attached</span>}</div><div className="suggestion"><span className="eyebrow">Suggested routing · {selected.modelVersion === "keyword-rules" ? "original rules" : selected.modelVersion === "keyword-fallback" ? "keyword fallback" : "trained model"}</span><strong>{selected.suggestedCategory}</strong><p>{selected.confidence}% routing score. Confirm the category before dispatch.</p>
              {intakeReasons.length > 0 && <ul className="intake-reasons">{intakeReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
              {duplicate && <button type="button" className="secondary-btn duplicate-link" onClick={() => {
                resetQueue();
                setSelectedId(duplicate.id);
              }}>Open matching report</button>}
              {selected.duplicateOf && !duplicate && <p>Matching report {selected.duplicateOf.slice(0, 8)} is outside this queue.</p>}
            </div><div className="edit-section"><label htmlFor="category">Assigned category</label><select id="category" value={selected.category} disabled={busy || role !== "admin"} onChange={(event) => void update({ category: event.target.value })}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select><button type="button" className="secondary-btn category-confirm" disabled={busy || Boolean(selected.categoryReviewedAt)} onClick={() => void update({ confirmCategory: true })}>{selected.categoryReviewedAt ? "Category checked" : "Confirm category"}</button></div><div className="detail-actions">{role === "admin" && <button type="button" className="secondary-btn" disabled={busy || selected.status === "review"} onClick={() => void update({ status: "review" })}>Move to review</button>}<button type="button" className="secondary-btn" disabled={busy || selected.status === "progress"} onClick={() => void update({ status: "progress" })}>Start progress</button><button type="button" className="primary-btn" disabled={busy || selected.status === "resolved"} onClick={() => void update({ status: "resolved" })}>Mark resolved</button></div>{!inDemo && <div className="audit-panel"><strong>Audit history</strong>{auditEvents.length ? <ul>{auditEvents.map((event, index) => <li key={`${event.created_at}-${index}`}><span>{event.action.replaceAll("_", " ")} · {event.actor}<small className="audit-details">{Object.entries(event.details).map(([key, value]) => `${key}: ${String(value)}`).join(" · ")}</small></span><small>{when(event.created_at)}</small></li>)}</ul> : <p>No recorded changes yet.</p>}</div>}</div> : <div className="empty"><strong>Select a report</strong><span>Details and routing suggestions appear here.</span></div>}
          </section>
        </div>
        <QueueInsights reports={complaints} ready={inDemo || (!loading && !error)} inDemo={inDemo} />
        <RoutingDemo />
        <DevOps />
      </div>
    </main>
    <dialog ref={dialog} className="modal" aria-labelledby="form-title" onClose={() => setShowForm(false)} onCancel={(event) => { if (busy) event.preventDefault(); }}><div className="modal-head"><div><h2 id="form-title">New service report</h2><p>Describe the issue, then check its location on the map.</p></div><button className="close-btn" aria-label="Close form" disabled={busy} onClick={() => setShowForm(false)}>×</button></div><form className="form-body" onSubmit={submit}><div><label htmlFor="title">Issue title</label><input id="title" autoFocus required minLength={5} maxLength={120} placeholder="e.g. Blocked sewer drain" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></div><div><label htmlFor="description">Description</label><textarea id="description" required minLength={10} maxLength={2000} placeholder="What happened? Include details that will help a city team locate and assess the issue." value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div><div className="form-row"><div><label htmlFor="address">Street address</label><input id="address" required minLength={5} maxLength={200} placeholder="e.g. 125 5th Avenue" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></div><div><label htmlFor="borough">Borough</label><select id="borough" value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{boroughs.map((borough) => <option key={borough}>{borough}</option>)}</select></div></div><div className="location-step"><div><strong>1 · Check on map</strong><p>NYC address data locates the report. Drainage issues also check public catch basins within 120 m.</p></div><button type="button" className="secondary-btn" disabled={checkingLocation || form.address.trim().length < 5} onClick={() => void checkFormLocation()}>{checkingLocation ? "Checking…" : "Check on map"}</button></div>{formCheck && checkedKey === locationKey(form) && <p className={`location-result ${formCheck.status}`} role="status">{formCheck.message}</p>}{formCheck && checkedKey === locationKey(form) && <div className="form-map"><CityMap reports={[]} check={formCheck} selectedId={null} onSelect={() => {}} /></div>}{mapError && <p className="error" role="alert">{mapError}</p>}{(inDemo ? demoError : error) && <p className="error" role="alert">{inDemo ? demoError : error}</p>}<div className="form-actions"><button type="button" className="secondary-btn" disabled={busy} onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="primary-btn" disabled={busy || !formCheck || checkedKey !== locationKey(form)}>{busy ? "Submitting…" : "Submit report"}</button></div></form></dialog>
  </div>;
}
