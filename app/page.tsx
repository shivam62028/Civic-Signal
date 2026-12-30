"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CityMap } from "./city-map";
import type { LocationCheck } from "../lib/location-check";

type FormData = { title: string; description: string; address: string; borough: string; contactEmail?: string };
type Tracked = { id: string; title: string; borough: string; status: string; category: string; createdAt: string; updatedAt: string };
const boroughs = ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"];
const labels: Record<string, string> = { new: "Received", review: "Under review", progress: "Work in progress", resolved: "Resolved" };
const blank: FormData = { title: "", description: "", address: "", borough: "Manhattan", contactEmail: "" };
const keyOf = (form: FormData) => `${form.address.trim()}|${form.borough}|${form.title.trim()}|${form.description.trim()}`;

async function locationCheck(form: FormData) {
  const params = new URLSearchParams({ address: form.address.trim(), borough: form.borough, issue: `${form.title} ${form.description}` });
  const response = await fetch(`/api/location-check?${params}`);
  const data = await response.json() as LocationCheck & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Could not check the location.");
  return data;
}

export default function ResidentPortal() {
  const [form, setForm] = useState<FormData>(blank);
  const [check, setCheck] = useState<LocationCheck | null>(null);
  const [sample, setSample] = useState<LocationCheck | null>(null);
  const [checkedKey, setCheckedKey] = useState("");
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [submitted, setSubmitted] = useState<Tracked | null>(null);
  const [lookup, setLookup] = useState("");
  const [tracked, setTracked] = useState<Tracked | null>(null);
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState("");
  const successRef = useRef<HTMLElement>(null);

  useEffect(() => {
    void locationCheck({ address: "125 5th Avenue", borough: "Manhattan", title: "Blocked storm drain", description: "Storm drain near the curb" }).then(setSample).catch(() => {});
  }, []);

  useEffect(() => {
    if (submitted) successRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [submitted]);

  async function verify() {
    setError(""); setCheck(null); setCheckedKey("");
    if (form.address.trim().length < 5) {
      setError("Enter a full NYC street address, such as 125 5th Avenue, to check it on the map.");
      return;
    }
    setChecking(true);
    try { const result = await locationCheck(form); setCheck(result); setCheckedKey(keyOf(form)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not check the address."); }
    finally { setChecking(false); }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!check || checkedKey !== keyOf(form)) { setError("Check the current address on the map first."); return; }
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/complaints", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, photo }) });
      const data = await response.json() as { complaint?: Tracked; error?: string };
      if (!response.ok || !data.complaint) throw new Error(data.error ?? "Could not submit the report.");
      setSubmitted(data.complaint); setLookup(data.complaint.id); setTracked(data.complaint);
      setForm(blank); setCheck(null); setCheckedKey(""); setPhoto(""); setPhotoName(""); setPhotoInputKey((key) => key + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit the report."); }
    finally { setSubmitting(false); }
  }

  async function choosePhoto(file?: File) {
    setError(""); setPhoto(""); setPhotoName(""); setPhotoLoading(false);
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 1_000_000) {
      setError("Choose a JPEG, PNG, or WebP photo under 1 MB.");
      setPhotoInputKey((key) => key + 1);
      return;
    }
    setPhotoLoading(true);
    const reader = new FileReader();
    reader.onload = () => { setPhoto(String(reader.result)); setPhotoName(file.name); setPhotoLoading(false); };
    reader.onerror = () => { setError("Could not read the photo. Try another file."); setPhotoLoading(false); };
    reader.readAsDataURL(file);
  }

  async function track(event: React.FormEvent) {
    event.preventDefault(); setTracking(true); setTrackError(""); setTracked(null);
    try {
      const response = await fetch(`/api/track/${encodeURIComponent(lookup.trim())}`, { cache: "no-store" });
      const data = await response.json() as { report?: Tracked; error?: string };
      if (!response.ok || !data.report) throw new Error(data.error ?? "Could not find the report.");
      setTracked(data.report);
    } catch (cause) { setTrackError(cause instanceof Error ? cause.message : "Could not find the report."); }
    finally { setTracking(false); }
  }

  const currentCheck = checkedKey === keyOf(form) ? check : null;

  return <div className="resident-shell">
    <header className="resident-header"><Link href="/" className="resident-brand"><Image src="/civic-signal.png" width={40} height={40} alt="" /><span>Civic Signal</span></Link><nav aria-label="Resident navigation"><a href="#file">File a complaint</a><a href="#track">Track a report</a><Link href="/worker" className="worker-entry">Worker portal ↗</Link></nav></header>
    <main>
      <section className="resident-intro"><div><span className="resident-kicker">New York City · Resident portal</span><h1>Your neighbourhood.<br /><em>Your signal.</em></h1><p>Report a street or neighbourhood issue, check the location on a real map, and keep your reference number to follow its progress.</p><div className="resident-intro-actions"><a className="primary-btn" href="#file">File a complaint ↓</a><a className="secondary-btn" href="#track">Track your report →</a></div></div><div className="resident-intro-stat"><strong>01</strong><span>Locate the issue</span><strong>02</strong><span>Send the report</span><strong>03</strong><span>Follow progress</span></div></section>
      <section className="resident-workspace" id="file" aria-labelledby="file-title"><div className="resident-section-heading"><span className="resident-kicker">File a complaint</span><h2 id="file-title">Start with the place.</h2><p>Describe what you saw. The map places your address and checks public drainage data when relevant.</p></div><div className="resident-grid"><div className="resident-map-wrap"><CityMap reports={[]} check={currentCheck ?? sample} selectedId={null} onSelect={() => {}} /><div className="resident-map-caption"><strong>{currentCheck?.addressLabel ?? sample?.addressLabel ?? "Example: 125 5th Avenue, Manhattan"}</strong><span>{currentCheck?.message ?? "The example map shows public catch basins near a sample NYC address."}</span></div></div><form className="resident-form" onSubmit={(event) => void submit(event)}><div className="resident-form-top"><span>NEW SERVICE REPORT</span><strong>Tell us what needs attention</strong></div><div className="resident-fields"><label htmlFor="resident-title">Issue title</label><input id="resident-title" required minLength={5} maxLength={120} placeholder="e.g. Blocked sewer drain" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><label htmlFor="resident-description">Description</label><textarea id="resident-description" required minLength={10} maxLength={2000} placeholder="What happened? Include details that help locate the issue." value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /><div className="resident-address-row"><div><label htmlFor="resident-address">Street address</label><input id="resident-address" required minLength={5} maxLength={200} placeholder="125 5th Avenue" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></div><div><label htmlFor="resident-borough">Borough</label><select id="resident-borough" value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{boroughs.map((borough) => <option key={borough}>{borough}</option>)}</select></div></div><p className="resident-address-hint">Enter a full NYC street address, for example 125 5th Avenue.</p><label htmlFor="resident-email">Email for status updates (optional)</label><input id="resident-email" type="email" maxLength={254} autoComplete="email" placeholder="you@example.com" value={form.contactEmail ?? ""} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} /><label htmlFor="resident-photo">Photo evidence (optional, under 1 MB)</label><input key={photoInputKey} id="resident-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void choosePhoto(event.target.files?.[0])} />{photoName && <p className="resident-address-hint">Attached: {photoName}</p>}<button className="secondary-btn resident-check-btn" type="button" disabled={checking} onClick={() => void verify()}>{checking ? "Checking location…" : "◎ Check address on map"}</button>{currentCheck && <p className={`location-result ${currentCheck.status}`} role="status">{currentCheck.message}</p>}<p className="resident-caveat">A mapped asset supports the location. It cannot confirm that the reported fault exists. City workers review uncertain reports.</p>{error && <p className="error" role="alert">{error}</p>}<button className="primary-btn resident-submit" type="submit" disabled={submitting || photoLoading || !check || checkedKey !== keyOf(form)}>{submitting ? "Sending report…" : "Submit complaint →"}</button></div></form></div></section>
      {submitted && <section ref={successRef} className="resident-success" role="status"><span aria-hidden="true">✓</span><div><strong>Report received</strong><p>Keep this reference number to check your status: <code>{submitted.id}</code></p></div><button type="button" className="secondary-btn" onClick={() => { navigator.clipboard.writeText(submitted.id).catch(() => {}); }}>Copy reference</button></section>}
      <section className="resident-track" id="track" aria-labelledby="track-title"><div><span className="resident-kicker">Track a complaint</span><h2 id="track-title">Know what happens next.</h2><p>Enter the reference number from your submission. Only a report’s status and basic details appear here.</p></div><div className="track-card"><form onSubmit={(event) => void track(event)}><label htmlFor="track-reference">Report reference</label><div className="track-row"><input id="track-reference" placeholder="Paste your reference number" value={lookup} onChange={(event) => setLookup(event.target.value)} required /><button type="submit" className="primary-btn" disabled={tracking}>{tracking ? "Checking…" : "Find report"}</button></div></form>{trackError && <p className="error" role="alert">{trackError}</p>}{tracked && <div className="tracked-report" role="status"><span className={`badge ${tracked.status}`}>{labels[tracked.status] ?? tracked.status}</span><h3>{tracked.title}</h3><p>{tracked.borough} · {tracked.category}</p><small>Last updated {new Date(tracked.updatedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}</small></div>}</div></section>
    </main><footer className="resident-footer"><span>Civic Signal · NYC service request prototype</span><Link href="/worker">Worker workspace ↗</Link></footer>
  </div>;
}
