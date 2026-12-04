/**
 * Simple, dependency-free header. `links` = [{ label, href }]; `current` = active href.
 * Want the animated PillNav instead? See the swap instructions in the starter README (src/vendor/PillNav).
 */
export default function Header({ brand = 'My App', logo = '/logo.svg', links = [], current, right }) {
  return (
    <header className="header">
      <div className="container header__inner">
        <a className="brand" href="#/">
          {logo && <img src={logo} alt="" />}
          <span>{brand}</span>
        </a>
        <nav className="nav" aria-label="Main">
          {links.map(l => (
            <a key={l.href} href={l.href} aria-current={current === l.href ? 'page' : undefined}>{l.label}</a>
          ))}
        </nav>
        <div className="row">{right}</div>
      </div>
    </header>
  );
}
