import { useEffect, useRef, useState } from 'react';
import { findPad, moved, saveWheel, snapshot } from './controles';
import { PRIMARY, SECONDARY } from '../workshop3d/ui';

const STEPS = [
  ['left', 'Girá el volante a la izquierda, hasta el tope o por lo menos media vuelta, y dejalo ahí'],
  ['right', 'Ahora giralo a la derecha, lo mismo, y dejalo ahí'],
  ['throttle', 'Centrá el volante y apretá a fondo el acelerador'],
  ['brake', 'Apretá a fondo el freno'],
  ['up', 'Tocá la leva o el botón para subir un cambio'],
  ['down', 'Tocá la leva o el botón para bajar un cambio'],
];

// Cada volante numera distinto sus ejes: se le pide al piloto que mueva cada cosa y se anota cuál fue.
export default function Volante({ onDone, onCancel }) {
  const [pad, setPad] = useState(() => findPad()?.id || null);
  const [step, setStep] = useState(-1);
  const [amount, setAmount] = useState(0);
  const [degrees, setDegrees] = useState(900);
  const rest = useRef(null);
  const best = useRef(null);
  const setup = useRef({});

  useEffect(() => {
    let request;
    const watch = () => {
      const current = findPad(pad);
      if (current && current.id !== pad) setPad(current.id);
      if (current && step >= 0 && rest.current) {
        const found = moved(current, rest.current);
        if (found && found.change >= (best.current?.change || 0)) best.current = found;
        setAmount(best.current?.change || 0);
      }
      request = requestAnimationFrame(watch);
    };
    request = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(request);
  }, [pad, step]);

  const begin = () => {
    rest.current = snapshot(findPad(pad));
    best.current = null;
    setAmount(0);
    setStep(0);
  };
  const next = () => {
    setup.current[STEPS[step][0]] = best.current;
    best.current = null;
    setAmount(0);
    if (step + 1 < STEPS.length) { setStep(step + 1); return; }
    // Lo que se giró en la prueba puede no ser el tope: se completa el recorrido del eje.
    ['left', 'right'].forEach(side => { const part = setup.current[side]; if (part?.axis !== undefined) part.full = part.rest + Math.sign(part.full - part.rest); });
    const result = { id: pad, degrees, ...setup.current };
    saveWheel(result);
    onDone(result);
  };

  return (
    <div className="border border-fuchsia-300/40 bg-racing-card p-6">
      <h2 className="font-racing text-2xl font-bold text-white">Configurar el volante</h2>
      {!pad ? <p className="mt-3 max-w-[60ch] text-base text-gray-300">Conectá el volante y tocá cualquiera de sus botones para que el navegador lo reconozca.</p> : null}
      {pad && step < 0 ? (
        <>
          <p className="mt-3 text-base text-gray-300">Encontrado: <strong className="text-white">{pad.replace(/\s*\(.*$/, '')}</strong>. Dejá el volante derecho y los pedales sueltos.</p>
          <label className="mt-4 flex flex-wrap items-center gap-3 text-base text-gray-300">Cuántos grados gira de tope a tope
            <select value={degrees} onChange={event => setDegrees(Number(event.target.value))} className="min-h-11 border border-white/25 bg-black px-3 text-white">
              {[270, 360, 540, 720, 900, 1080].map(value => <option key={value} value={value}>{value}°</option>)}
            </select>
          </label>
        </>
      ) : null}
      {step >= 0 ? (
        <>
          <p className="mt-3 text-sm text-gray-400">Paso {step + 1} de {STEPS.length}</p>
          <p className="mt-1 text-lg text-white">{STEPS[step][1]}.</p>
          <div className="mt-4 h-2 max-w-md bg-white/10"><div className="h-full origin-left bg-fuchsia-300" style={{ transform: `scaleX(${Math.min(1, amount)})` }} /></div>
        </>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-3">
        {pad && step < 0 ? <button type="button" className={PRIMARY} onClick={begin}>Empezar</button> : null}
        {step >= 0 ? <button type="button" className={`${PRIMARY} disabled:opacity-40`} disabled={!amount} onClick={next}>{step + 1 < STEPS.length ? 'Listo, siguiente' : 'Terminar'}</button> : null}
        <button type="button" className={SECONDARY} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}
