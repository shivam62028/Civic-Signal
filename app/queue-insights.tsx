type InsightReport = {
  borough: string;
  category: string;
  status: string;
  duplicateOf: string | null;
};

function Breakdown({ title, values }: { title: string; values: string[] }) {
  const groups = new Map<string, number>();
  for (const value of values) groups.set(value, (groups.get(value) ?? 0) + 1);
  const ranked = [...groups].sort(([left, a], [right, b]) => b - a || left.localeCompare(right));

  return <div className="insight-breakdown">
    <div className="insight-breakdown-head"><h3>{title}</h3><span>{ranked.length} {ranked.length === 1 ? "group" : "groups"}</span></div>
    <ul>{ranked.map(([label, count]) => <li key={label}>
      <div className="insight-row-label"><span>{label}</span><strong>{count}<small> / {values.length}</small></strong></div>
      <div className="insight-track" role="meter" aria-label={`${label}: ${count} of ${values.length} reports`} aria-valuemin={0} aria-valuemax={values.length} aria-valuenow={count}>
        <span style={{ width: `${count / values.length * 100}%` }} />
      </div>
    </li>)}</ul>
  </div>;
}

export function QueueInsights({ reports, ready, inDemo }: {
  reports: InsightReport[];
  ready: boolean;
  inDemo: boolean;
}) {
  return <section className="panel queue-insights" id="insights" aria-labelledby="insights-heading">
    <div className="panel-header insights-header">
      <div>
        <h2 className="panel-title" id="insights-heading">Queue insights</h2>
        <p className="panel-description">{inDemo ? "Sample report activity" : "Activity across recent reports"}</p>
      </div>
      {ready && reports.length > 0 && <span className="insights-total">{reports.length} reports</span>}
    </div>
    {!ready || !reports.length ? <div className="empty">{ready ? "Add a report to see queue trends." : "Insights appear when reports are available."}</div> :
      <div className="insights-body">
        <div className="insight-summary">
          <div className="insight-tile"><span>Open reports</span><strong>{reports.filter((report) => report.status !== "resolved").length}</strong><small>Awaiting resolution</small></div>
          <div className="insight-tile"><span>Possible duplicates</span><strong>{reports.filter((report) => report.duplicateOf).length}</strong><small>Linked for review</small></div>
          <div className="insight-tile"><span>Resolved</span><strong>{Math.round(100 * reports.filter((report) => report.status === "resolved").length / reports.length)}%</strong><small>Of all reports</small></div>
        </div>
        <div className="insights-grid">
          <Breakdown title="By assigned category" values={reports.map((report) => report.category)} />
          <Breakdown title="By borough" values={reports.map((report) => report.borough)} />
        </div>
        <p className="insights-footnote">Showing {inDemo ? "the current demo" : "up to 200 recent reports"}, before queue filters.</p>
      </div>}
  </section>;
}
