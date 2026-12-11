import { useEffect, useRef } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { loadStandingsDesignFonts, standingsImageDesigns } from '../utils/standingsImageDesigns';

// Datos de muestra para dibujar la vista previa de cada diseño.
const sampleStandings = [
  { idpiloto: 1, position: 1, piloto: 'Juan Pérez', marca: 'Ford', modelo: 'Falcon', total: 182.5 },
  { idpiloto: 2, position: 2, piloto: 'Martín Gómez', marca: 'Chevrolet', modelo: 'Camaro', total: 171 },
  { idpiloto: 3, position: 3, piloto: 'Lucas Fernández', marca: 'Dodge', modelo: 'Cherokee', total: 160 },
  { idpiloto: 4, position: 4, piloto: 'Diego Rodríguez', marca: 'Toyota', modelo: 'Camry', total: 148.5 },
  { idpiloto: 5, position: 5, piloto: 'Pablo Sánchez', marca: 'Ford', modelo: 'Mustang', total: 131 },
  { idpiloto: 6, position: 6, piloto: 'Nicolás Díaz', marca: 'Chevrolet', modelo: 'Camaro', total: 120 },
  { idpiloto: 7, position: 7, piloto: 'Facundo López', marca: 'Torino', modelo: 'Cherokee', total: 104 },
  { idpiloto: 8, position: 8, piloto: 'Santiago Romero', marca: 'Dodge', modelo: 'Cherokee', total: 97.5 },
  { idpiloto: 9, position: 9, piloto: 'Matías Álvarez', marca: 'Toyota', modelo: 'Camry', total: 80 },
  { idpiloto: 10, position: 10, piloto: 'Tomás Herrera', marca: 'Ford', modelo: 'Mustang', total: 62 },
];
const sampleAchievements = { 1: { poles: 2, sprints: 1, finals: 2 }, 2: { poles: 1, sprints: 2, finals: 1 }, 3: { poles: 0, sprints: 1, finals: 1 } };

const DesignPreview = ({ design, categoryName }) => {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context) return undefined;
    let active = true;
    const draw = () => active && design.draw(context, {
      championship: { categoria: categoryName || 'Categoría', temporada: 1, anio: new Date().getFullYear() },
      standings: sampleStandings,
      carLogos: [],
      categoryLogo: null,
      cadpoLogo: null,
      completedRounds: 3,
      nextRound: { circuito: 'Autódromo de ejemplo' },
      nextRoundLocation: 'Localidad, Provincia, Argentina',
      leaderTotal: sampleStandings[0].total,
      achievementsFor: standing => sampleAchievements[standing.idpiloto] || { poles: 0, sprints: 0, finals: 0 },
    });
    draw();
    loadStandingsDesignFonts(design).then(draw);
    return () => { active = false; };
  }, [design, categoryName]);
  return <canvas ref={canvasRef} width={1920} height={1080} className="block aspect-video w-full"/>;
};

const StandingsDesignPicker = ({ value, onChange, categoryName }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    {standingsImageDesigns.map(design => {
      const selected = (value || 'clasico') === design.id;
      return (
        <button
          key={design.id}
          type="button"
          onClick={() => onChange(design.id)}
          aria-pressed={selected}
          className={`group relative overflow-hidden border text-left transition ${selected ? 'border-cyan-300 ring-1 ring-cyan-300' : 'border-racing-border hover:border-gray-500'}`}
        >
          <DesignPreview design={design} categoryName={categoryName}/>
          <span className="block bg-racing-dark px-3 py-2">
            <span className="flex items-center gap-1.5 text-sm font-bold text-white">
              {selected ? <CheckCircleIcon className="h-4 w-4 text-cyan-300"/> : null}{design.nombre}
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-gray-400">{design.descripcion}</span>
          </span>
        </button>
      );
    })}
  </div>
);

export default StandingsDesignPicker;
