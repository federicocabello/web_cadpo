import { adjustmentNames } from '../data/setupSections';
import SectionIcon from '../workshop3d/SectionIcon';

// Lo que el campeonato deja tocar en el auto, cada ajuste con su ícono. Se marca en Administración → Formularios.
export default function ReleasedAdjustments({ adjustments = [], accent = 'text-yellow-300', className = '' }) {
  if (!adjustments.length) return <p className={`text-base font-semibold text-gray-200 ${className}`}>Setup fijo: no hay ajustes liberados en el mod.</p>;
  return (
    <div className={className}>
      <p className="text-base font-semibold text-white">Ajustes liberados del mod</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {adjustments.map(id => (
          <li key={id} className="flex min-h-10 items-center gap-2.5 border border-white/20 bg-black/55 px-3 py-1.5 text-sm font-semibold leading-tight text-white backdrop-blur-sm"><SectionIcon id={id} className={`h-6 w-6 shrink-0 ${accent}`} />{adjustmentNames[id]}</li>
        ))}
      </ul>
    </div>
  );
}
