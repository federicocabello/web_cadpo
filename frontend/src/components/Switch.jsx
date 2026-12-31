// Interruptor de encendido y apagado, con el estado escrito al lado. label: qué prende, para el lector de pantalla.
export default function Switch({ on, label, texts = ['Se ve', 'Oculto'], disabled, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="group/switch inline-flex min-h-9 shrink-0 items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-200 disabled:cursor-not-allowed disabled:opacity-45">
      <span aria-hidden="true" className={`text-right text-xs font-semibold ${on ? 'text-emerald-300' : 'text-gray-400'}`}>{texts[on ? 0 : 1]}</span>
      <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${on ? 'bg-emerald-500' : 'bg-gray-600 group-hover/switch:bg-gray-500'}`}>
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ease-out ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
