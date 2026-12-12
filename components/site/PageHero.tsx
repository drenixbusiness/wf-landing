// Top of an inner page: the design's rule title, display heading and lead over the page's scene frame.
export default function PageHero({ id, kicker, title, lead, children }: {
  id: string;
  kicker: React.ReactNode;
  title: React.ReactNode;
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="page-hero" aria-labelledby={id}>
      <div className="page-hero-copy">
        <p className="rule-title">{kicker}</p>
        <h1 className="display" id={id}>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </section>
  );
}
