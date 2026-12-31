import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircleIcon, QuestionMarkCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { ADMIN_PLAIN as PLAIN, ADMIN_STRONG as STRONG } from '../workshop3d/ui';
import { PARTS, partKey, partMeshes, placeOf } from '../workshop3d/piezas';

// Cómo se nombra cada pieza en las preguntas. none: qué contestar si el auto no la tiene.
const wording = (id, options) => ({
  front: options.front === 'trompa' ? { name: 'Trompa', the: 'la trompa', ask: '¿Esta es la trompa?', none: 'Adelante no se abre' } : { name: 'Capot', the: 'el capot', ask: '¿Este es el capot?', none: 'Adelante no se abre' },
  rear: options.engine === 'atras' ? { name: 'Tapa del motor', the: 'la tapa del motor', ask: '¿Esta es la tapa del motor?', none: 'Atrás no se abre' } : { name: 'Baúl', the: 'el baúl', ask: '¿Este es el baúl?', none: 'Atrás no se abre' },
  llantas: { name: 'Llantas', the: 'las llantas', ask: '¿Estas son las llantas?', none: 'No tiene llantas aparte' },
  gomas: { name: 'Gomas', the: 'las gomas', ask: '¿Estas son las gomas?' },
  carroceria: { name: 'Carrocería', the: 'la carrocería', ask: '¿Esta es la carrocería?' },
  vidrios: { name: 'Vidrios', the: 'los vidrios', ask: '¿Estos son los vidrios?', none: 'No tiene vidrios' },
}[id]);
const SHOWN = 12;

function Viewer({ model, part, selected, hidden, roles, onPick }) {
  const container = useRef(null);
  const picker = useRef(null);
  const pick = useRef(onPick);
  const [state, setState] = useState('cargando');
  useEffect(() => { pick.current = onPick; }, [onPick]);
  useEffect(() => {
    let cancelled = false;
    import('../workshop3d/selector').then(({ createPicker }) => {
      if (cancelled) return;
      picker.current = createPicker(container.current, model, mesh => pick.current(mesh));
      setState('listo');
    }).catch(error => { console.error('Piezas en 3D:', error); if (!cancelled) setState('error'); });
    return () => { cancelled = true; picker.current?.dispose(); picker.current = null; };
  }, [model]);
  useEffect(() => { if (state === 'listo') picker.current.show(selected, hidden, roles); }, [state, selected, hidden, roles]);
  useEffect(() => { if (state === 'listo') picker.current.look(part.view); }, [state, part]);
  if (state === 'error') return <p className="border border-racing-border p-4 text-[13px] text-gray-300">No se pudo mostrar el auto. Podés elegir las piezas por su nombre en las listas de abajo.</p>;
  return <div ref={container} className="aspect-video max-h-[60vh] w-full cursor-pointer overflow-hidden border border-racing-border bg-[#2a2f38]" />;
}

// Pregunta pieza por pieza si lo que se reconoció por los nombres es correcto. Lo que no, se toca en el auto.
// confirmed: las ya contestadas. onChange({ roles?, options? }, confirmed).
export default function WorkshopPieces({ model, roles, options, confirmed, busy, onChange }) {
  const [opened, setOpened] = useState(null); // la pieza que se volvió a abrir a mano
  const [fixing, setFixing] = useState(null); // la que se está corrigiendo
  const [notice, setNotice] = useState('');
  const part = PARTS.find(({ id }) => id === opened) || PARTS.find(({ id }) => !confirmed.includes(id));
  const selected = useMemo(() => new Set(part ? partMeshes(model, roles, options, part) : []), [model, roles, options, part]);
  const hidden = useMemo(() => new Set(model.meshes.filter(mesh => placeOf(mesh, options) === 'afuera')), [model, options]);

  const go = id => { setOpened(id); setFixing(null); setNotice(''); };
  const steps = (
    <ul aria-label="Piezas para confirmar" className="flex flex-wrap gap-2">
      {PARTS.map(({ id }) => {
        const done = confirmed.includes(id);
        const Icon = done ? CheckCircleIcon : QuestionMarkCircleIcon;
        return <li key={id}><button type="button" disabled={busy} aria-current={part?.id === id ? 'step' : undefined} onClick={() => go(id)} className={`${PLAIN} ${part?.id === id ? '!border-blue-300 !text-white' : ''}`}><Icon className={`h-5 w-5 ${done ? 'text-emerald-400' : 'text-yellow-300'}`} aria-label={done ? 'Confirmada' : 'Sin confirmar'} />{wording(id, options).name}</button></li>;
      })}
    </ul>
  );
  if (!part) return <section aria-label="Confirmar las piezas" className="space-y-3"><h4 className="font-racing text-lg font-bold text-white">Piezas confirmadas</h4>{steps}<p className="text-[13px] text-gray-400">Tocá una para volver a verla o cambiarla.</p></section>;

  const { id, place, role } = part;
  const words = wording(id, options);
  // clave → nombre para mostrar de lo que está marcado.
  const marked = new Map([...selected].map(mesh => [partKey(mesh, part), place ? partKey(mesh, part) : mesh.material.name]));
  const names = [...marked];
  const absent = !names.length && confirmed.includes(id); // ya contestaste que no la tiene
  const correcting = fixing === id || !names.length;
  const confirm = change => { onChange(change || {}, [...new Set([...confirmed, id])]); go(null); };
  const pending = confirmed.filter(item => item !== id);
  // Tocar algo que ya está marcado lo saca. Al marcar la primera pieza, esa parte del auto pasa a abrirse.
  const toggle = key => {
    const on = !marked.has(key);
    setFixing(id);
    if (place) onChange({ options: { ...options, pieces: { ...options.pieces, [key]: on ? place : '' }, ...(id === 'rear' ? { rear: 'levanta' } : options.front === 'nada' ? { front: 'capot' } : {}) } }, pending);
    else onChange({ roles: { ...roles, [key]: on ? role : 'otros' } }, pending);
  };
  const pick = mesh => {
    if (busy || !correcting) return;
    if (place && (mesh.corner || mesh.susp)) { setNotice('Eso es parte de la rueda. Tocá una pieza de la carrocería.'); return; }
    if (['llantas', 'gomas'].includes(role) && !mesh.corner) { setNotice('Eso no está en la rueda. Tocá una rueda.'); return; }
    const key = partKey(mesh, part);
    setNotice(`${marked.has(key) ? 'Sacaste' : 'Agregaste'} ${place ? key : mesh.material.name}.`);
    toggle(key);
  };
  const emptied = () => (place
    ? { options: { ...options, pieces: Object.fromEntries(Object.entries(options.pieces).map(([key, value]) => [key, value === place ? '' : value])) } }
    : { roles: Object.fromEntries(Object.entries(roles).map(([key, value]) => [key, value === role ? 'otros' : value])) });
  const clear = () => { onChange(emptied(), pending); setFixing(id); setNotice(''); };
  const none = () => {
    const change = emptied();
    if (place) change.options[id] = 'nada';
    confirm(change);
  };

  return (
    <section aria-label="Confirmar las piezas" className="space-y-3">
      {steps}
      <div>
        <h4 className="font-racing text-lg font-bold text-white">{absent ? words.none : !names.length ? `¿Cuál es ${words.the}?` : correcting ? `Marcá ${words.the}` : words.ask}</h4>
        <p className="mt-1 max-w-[75ch] text-[13px] text-gray-300">{absent ? 'Así lo dejaste. Si no es así, tocá la pieza en el auto.' : !names.length ? `No reconocí ${words.the}. Tocá la pieza en el auto${words.none ? ' o decime que no tiene' : ''}.` : correcting ? 'Tocá en el auto lo que falta. Si algo sobra, tocalo de nuevo y se saca.' : 'Es lo que se ve celeste. Arrastrá para girar el auto.'}</p>
      </div>
      <Viewer model={model} part={part} selected={selected} hidden={hidden} roles={roles} onPick={pick} />
      <p role="status" className={notice ? 'text-[13px] text-blue-200' : 'sr-only'}>{notice}</p>
      {names.length ? (
        <ul aria-label="Lo marcado" className="flex flex-wrap gap-2 text-[13px] text-gray-200">
          {names.slice(0, SHOWN).map(([key, name]) => <li key={key} className="flex min-h-8 min-w-0 items-center gap-1 border border-sky-400/40 bg-sky-400/10 px-2"><span className="truncate">{name}</span>{correcting ? <button type="button" disabled={busy} aria-label={`Sacar ${name}`} onClick={() => toggle(key)} className="flex h-8 w-7 items-center justify-center hover:text-white"><XMarkIcon className="h-4 w-4" /></button> : null}</li>)}
          {names.length > SHOWN ? <li className="flex min-h-8 items-center text-gray-400">y {names.length - SHOWN} más</li> : null}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {names.length ? <button type="button" disabled={busy} onClick={() => confirm()} className={STRONG}>{correcting ? 'Listo' : 'Sí, es correcto'}</button> : null}
        {names.length && !correcting ? <button type="button" disabled={busy} onClick={() => setFixing(id)} className={PLAIN}>No, elegir en el auto</button> : null}
        {names.length && correcting ? <button type="button" disabled={busy} onClick={clear} className={PLAIN}>Sacar todo</button> : null}
        {words.none && (correcting || place) ? <button type="button" disabled={busy} onClick={none} className={PLAIN}>{words.none}</button> : null}
        {id === 'front' ? <button type="button" disabled={busy} onClick={() => onChange({ options: { ...options, front: options.front === 'trompa' ? 'capot' : 'trompa' } }, pending)} className={PLAIN}>{options.front === 'trompa' ? 'Es un capot: se levanta' : 'Es una trompa: se saca entera'}</button> : null}
      </div>
    </section>
  );
}
