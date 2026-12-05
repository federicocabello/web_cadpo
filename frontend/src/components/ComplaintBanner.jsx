import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '@heroicons/react/24/solid';
import { complaintsApi } from '../services/api';
import { formatComplaintCountdown } from '../utils/complaintCountdown';

const REFRESH_MS = 60000;
const ROTATION_MS = 6000;

// Barra del encabezado mientras haya denuncias habilitadas. Si hay más de una fecha abierta, se alternan.
export default function ComplaintBanner() {
  const [events, setEvents] = useState([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    const load = () => complaintsApi.getContext()
      .then(({ data }) => { if (active) setEvents(data.data?.eventos || []); })
      .catch(error => console.error('Error cargando denuncias habilitadas:', error));
    load();
    const refresh = window.setInterval(load, REFRESH_MS);
    const clock = window.setInterval(() => setNow(Date.now()), ROTATION_MS);
    return () => { active = false; window.clearInterval(refresh); window.clearInterval(clock); };
  }, []);

  const open = events.filter(event => formatComplaintCountdown(event.cierre_denuncias, now));
  const visible = open.length > 0;
  useEffect(() => {
    if (!visible) return undefined;
    document.documentElement.style.setProperty('--cadpo-alert-height', '2.75rem');
    return () => document.documentElement.style.removeProperty('--cadpo-alert-height');
  }, [visible]);

  if (!visible) return null;
  const event = open[Math.floor(now / ROTATION_MS) % open.length];
  return <Link to="/denuncias" className="complaint-banner group relative flex h-11 w-full items-center justify-center overflow-hidden px-3 font-display uppercase text-black" aria-label="Abrir el formulario de denuncias">
    <span className="relative flex min-w-0 items-center gap-3 sm:gap-4">
      <span className="complaint-banner-light h-3 w-3 shrink-0 rounded-full bg-red-700" aria-hidden="true"/>
      <span className="flex min-w-0 flex-col leading-tight lg:flex-row lg:items-center lg:gap-4">
        <strong className="truncate text-[15px] font-bold leading-[18px] lg:text-xl">Formulario de denuncias habilitado</strong>
        <span className="truncate text-[13px] font-semibold leading-4 lg:border-l lg:border-black/40 lg:pl-4 lg:text-lg">{event.categoria_logo ? <img src={event.categoria_logo} alt="" className="mr-1.5 inline-block h-4 w-auto max-w-12 object-contain align-[-3px] lg:mr-2.5 lg:h-8 lg:max-w-20 lg:align-middle" onError={error => { error.currentTarget.style.display = 'none'; }}/> : null}{event.categoria} · Fecha {event.ronda}<span className="px-1.5 lg:px-2.5">|</span>Cierra en <strong className="font-bold tabular-nums">{formatComplaintCountdown(event.cierre_denuncias, now)}</strong></span>
      </span>
      <ArrowRightIcon className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"/>
    </span>
  </Link>;
}
