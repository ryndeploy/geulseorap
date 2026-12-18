export function ComingSoon({
  title,
  lead,
  points,
  step,
}: {
  title: string;
  lead: string;
  points: string[];
  step: string;
}) {
  return (
    <main className="page">
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
      <section className="card">
        <div className="card-head">
          <h2>여기에 들어올 것</h2>
          <span className="badge">{step}</span>
        </div>
        <ul className="fine">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
