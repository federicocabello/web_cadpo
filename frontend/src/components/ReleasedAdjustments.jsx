import { adjustmentNames } from '../data/setupSections';
import SectionIcon from '../workshop3d/SectionIcon';

// Lo que el campeonato deja tocar en el auto, cada ajuste con su ícono. Se marca en Administración → Formularios.
export default function ReleasedAdjustments({ adjustments = [], accent = 'text-yellow-300', compact = false, className = '' }) {
  if (!adjustments.length) return <p className={`font-semibold text-gray-200 ${compact ? 'text-sm' : 'text-base'} ${className}`}>Setup fijo: no hay ajustes liberados en el mod.</p>;
  return (
    <div className={className}>
      <p className={`font-semibold text-white ${compact ? 'text-sm' : 'text-base'}`}>Ajustes liberados del mod</p>
      <ul className={`flex flex-wrap ${compact ? 'mt-1.5 gap-1.5' : 'mt-2 gap-2'}`}>
        {adjustments.map(id => (
          <li key={id} className={`flex items-center border border-white/20 bg-black/55 font-semibold leading-tight text-white backdrop-blur-sm ${compact ? 'gap-1.5 px-2 py-1 text-xs' : 'min-h-10 gap-2.5 px-3 py-1.5 text-sm'}`}><SectionIcon id={id} className={`shrink-0 ${compact ? 'h-4 w-4' : 'h-6 w-6'} ${accent}`} />{adjustmentNames[id]}</li>
        ))}
      </ul>
    </div>
  );
}
