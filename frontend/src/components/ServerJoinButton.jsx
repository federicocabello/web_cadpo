import { LockClosedIcon } from '@heroicons/react/24/solid';

export default function ServerJoinButton({ href, className = '', variant = 'red', steady = false, label = 'Ingresar al servidor', maintenance = false }) {
  if (!href) return null;

  // Con el servidor apagado queda bloqueado, del mismo tamaño que el botón normal.
  if (maintenance) {
    return (
      <span
        role="link"
        aria-disabled="true"
        title="El servidor está apagado"
        className={`inline-flex cursor-not-allowed select-none items-center gap-3 border border-white/15 bg-white/[0.06] px-5 py-3 font-racing text-sm font-bold uppercase text-gray-400 ${className}`}
      >
        <LockClosedIcon className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
        Servidor en mantenimiento
      </span>
    );
  }

  const variantClasses = variant === 'green'
    ? 'server-action-green border-emerald-300 bg-emerald-600 shadow-[0_0_25px_rgba(16,185,129,0.3)] hover:bg-emerald-500'
    : 'server-action-red border-red-400 bg-racing-red shadow-racing';

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`server-action-button inline-flex items-center gap-3 border px-5 py-3 font-racing text-sm font-bold uppercase text-white transition-colors ${steady ? '' : 'transition-transform hover:-translate-y-0.5 active:scale-95'} ${variantClasses} ${className}`}
    >
      <span className="server-join-flag h-5 w-7 border border-white/60" aria-hidden="true" />
      {label}
    </a>
  );
}
