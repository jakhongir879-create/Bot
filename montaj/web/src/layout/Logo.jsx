import { BRAND } from '../brand.js'

// Mark: a speech bubble with an "S" (you speak, we edit). Brief: replica/brand.md
export function Mark({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H30l-12 10v-10h-4A10 10 0 0 1 4 40V16A10 10 0 0 1 14 6z" fill="var(--color-accent)" />
      <path d="M41 19.5c-2.2-1.9-5.3-3-8.6-3-5.7 0-9.6 3-9.6 7.3 0 9.2 17.6 4.8 17.6 11.7 0 2.8-3 4.8-7.6 4.8-3.8 0-7-1.4-9.2-3.6"
        fill="none" stroke="var(--color-on-accent)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-extrabold">
      <Mark />
      {BRAND.name}
    </span>
  )
}
