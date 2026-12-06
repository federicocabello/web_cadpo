import { useId } from 'react'

// Logo de Instagram con su degradado.
const InstagramIcon = ({ className = '' }) => {
  // Cada logo usa su propio degradado: puede haber varios en la misma página.
  const gradient = `instagram${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={gradient} x1="4" x2="20" y1="20" y2="4" gradientUnits="userSpaceOnUse">
          <stop stopColor="#feda75" />
          <stop offset="0.3" stopColor="#fa7e1e" />
          <stop offset="0.55" stopColor="#d62976" />
          <stop offset="0.78" stopColor="#962fbf" />
          <stop offset="1" stopColor="#4f5bd5" />
        </linearGradient>
      </defs>
      <rect width="17" height="17" x="3.5" y="3.5" rx="5" stroke={`url(#${gradient})`} strokeWidth="1.9" />
      <circle cx="12" cy="12" r="3.6" stroke={`url(#${gradient})`} strokeWidth="1.9" />
      <circle cx="17.1" cy="6.9" r="1.1" fill={`url(#${gradient})`} />
    </svg>
  )
}

export default InstagramIcon
