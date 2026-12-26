import { lazy, Suspense, useState } from 'react';
import WorkshopAdmin from './WorkshopAdmin';

const PhysicsEditor = lazy(() => import('../fisicas/Editor'));
const PARTS = [['fisicas', 'Físicas de un auto'], ['taller', 'Taller de la web']];

// Administración → Taller. Las dos partes quedan armadas al cambiar, para no perder lo que se está editando.
export default function SetupAdmin() {
  const [part, setPart] = useState('fisicas');
  return (
    <div className="space-y-6">
      <div role="group" aria-label="Partes de Taller" className="flex flex-wrap gap-2 border-b border-racing-border pb-4">
        {PARTS.map(([id, label]) => <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)} className={`min-h-11 border px-5 font-racing text-lg font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200 ${part === id ? 'border-blue-300 bg-blue-300 text-black' : 'border-white/20 bg-black/30 text-gray-200 hover:border-blue-300 hover:text-white'}`}>{label}</button>)}
      </div>
      <div hidden={part !== 'fisicas'}><Suspense fallback={<p role="status" className="p-6 text-gray-300">Cargando…</p>}><PhysicsEditor /></Suspense></div>
      <div hidden={part !== 'taller'}><WorkshopAdmin /></div>
    </div>
  );
}
