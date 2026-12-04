export default function Card({ title, subtitle, footer, children, className = '' }) {
  return (
    <section className={`card ${className}`.trim()}>
      {title && <h3 className="card__title">{title}</h3>}
      {subtitle && <p className="muted" style={{ marginBottom: '.75rem' }}>{subtitle}</p>}
      {children}
      {footer && <div className="card__footer">{footer}</div>}
    </section>
  );
}
