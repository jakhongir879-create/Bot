import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
export function PageHeader({ title, back, sub, step }) {
  return (
    <div className="mb-5">
      {back && <Link to={back} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-accent"><ArrowLeft className="size-4" aria-hidden />Orqaga</Link>}
      {step && <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{step}</p>}
      <h1 className="text-xl font-extrabold">{title}</h1>
      {sub && <p className="mt-1 text-text-muted">{sub}</p>}
    </div>
  )
}
