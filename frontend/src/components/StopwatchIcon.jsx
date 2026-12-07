// Cronómetro con la aguja girando, para marcar lo que está en vivo.
export default function StopwatchIcon({ className = '' }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="13.5" r="7.5"/>
    <path d="M10 2.5h4M12 2.5v3.5M18.5 6.5l1.5-1.5"/>
    <line className="stopwatch-hand" x1="12" y1="13.5" x2="12" y2="8.5"/>
  </svg>;
}
