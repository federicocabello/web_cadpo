import { Link, useLocation } from 'react-router-dom';
import { FlagIcon, TagIcon } from '@heroicons/react/24/solid';

const TABS = [
  { to: '/campeonatos', label: 'Campeonatos', Icon: FlagIcon },
  { to: '/categorias', label: 'Categorías', Icon: TagIcon },
];

// Campeonatos y Categorías comparten la misma sección del menú: se pasa de una a otra con estas pestañas.
export default function ChampionshipTabs() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Secciones de Campeonatos" className="border-b border-racing-border bg-black/40">
      <div className="mx-auto grid max-w-7xl grid-cols-2 sm:flex sm:px-6">
        {TABS.map(({ to, label, Icon }) => {
          const selected = (to === '/categorias') === (pathname === '/categorias');
          return (
            <Link key={to} to={to} aria-current={selected ? 'page' : undefined} className={`inline-flex min-h-14 items-center justify-center gap-2.5 border-b-2 px-4 font-racing text-lg font-bold uppercase transition-colors duration-150 sm:px-8 sm:text-xl ${selected ? 'border-racing-red bg-racing-red/10 text-white' : 'border-transparent text-gray-400 hover:bg-white/[0.04] hover:text-white'}`}>
              <Icon className={`h-5 w-5 ${selected ? 'text-racing-red' : ''}`} aria-hidden="true" />{label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
