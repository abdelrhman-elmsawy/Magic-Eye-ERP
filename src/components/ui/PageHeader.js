export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className = ""
}) {
  return (
    <header className={`app-page-header ${className}`.trim()}>
      <div className="app-page-heading">
        {eyebrow && <p className="app-page-eyebrow">{eyebrow}</p>}
        <h1 className="app-page-title">{title}</h1>
        {description && <p className="app-page-description">{description}</p>}
      </div>
      {actions && <div className="app-page-actions">{actions}</div>}
    </header>
  );
}
