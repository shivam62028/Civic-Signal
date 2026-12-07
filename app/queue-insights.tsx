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
    <h3>{title}</h3>
    <ul>{ranked.map(([label, count]) => <li key={label}>
      <div><span>{label}</span><strong>{count}</strong></div>
      <progress value={count} max={values.length} aria-label={`${label}: ${count} of ${values.length} reports`} />
    </li>)}</ul>
  </div>;
}

export function QueueInsights({ reports, ready, inDemo }: {
  reports: InsightReport[];
  ready: boolean;
  inDemo: boolean;
}) {
  return <section className="panel queue-insights" id="insights" aria-labelledby="insights-heading">
    <div className="panel-header">
      <div>
        <h2 className="panel-title" id="insights-heading">Queue insights</h2>
        <p className="panel-description">{inDemo ? "All sample reports" : "Up to 200 most recent reports"} · Before queue filters</p>
      </div>
    </div>
    {!ready || !reports.length ? <div className="empty">{ready ? "Add a report to see queue trends." : "Insights appear when reports are available."}</div> :
      <div className="insights-body">
        <div className="insight-summary">
          <div><strong>{reports.filter((report) => report.status !== "resolved").length}</strong><span>Open reports</span></div>
          <div><strong>{reports.filter((report) => report.duplicateOf).length}</strong><span>Possible duplicates</span></div>
          <div><strong>{Math.round(100 * reports.filter((report) => report.status === "resolved").length / reports.length)}%</strong><span>Resolved</span></div>
        </div>
        <div className="insights-grid">
          <Breakdown title="By assigned category" values={reports.map((report) => report.category)} />
          <Breakdown title="By borough" values={reports.map((report) => report.borough)} />
        </div>
      </div>}
  </section>;
}
