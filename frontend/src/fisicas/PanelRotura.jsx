import { speedAt } from './calculos';
import { Card, Goal, IniInput, PLAIN, format, usePhysics } from './campos';
import { iniNumber, iniValue, round, setIni } from './datos';
import { LIFE, damageOf } from './rotura';

const time = seconds => (!Number.isFinite(seconds) ? 'No se rompe' : seconds >= 120 ? `${format(seconds / 60, 1)} min` : `${format(seconds, seconds < 10 ? 1 : 0)} s`);
const OVER = [100, 250, 500, 1000, 1500, 2000];

function Field({ title, help, children }) {
  return <div className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_17rem]"><div><p className="font-semibold text-gray-100">{title}</p>{help ? <p className="mt-0.5 max-w-[60ch] text-sm leading-snug text-gray-400">{help}</p> : null}</div>{children}</div>;
}

// Régimen del motor de punta a punta: normal, corte, daño y rotura.
function Scale({ engine, damage }) {
  const breaks = damage.breaksAt(1);
  const end = Math.max(engine.limiter, damage.on ? damage.rpm + Math.min(breaks - damage.rpm, 2500) : 0) * 1.05;
  const at = rpm => `${Math.min(100, Math.max(0, (rpm / end) * 100))}%`;
  const safe = damage.on ? Math.min(engine.limiter, damage.rpm) : engine.limiter;
  return (
    <div>
      <div role="img" aria-label={`Corta a ${format(engine.limiter)} RPM. ${damage.on ? `Se daña desde ${format(damage.rpm)} RPM.` : 'No se daña por vueltas.'}`} className="relative h-7 overflow-hidden bg-zinc-700">
        <span className="absolute inset-y-0 left-0 bg-blue-300" style={{ width: at(safe) }} />
        {damage.on ? <span className="absolute inset-y-0 bg-yellow-400" style={{ left: at(damage.rpm), right: `calc(100% - ${at(breaks)})` }} /> : null}
        {damage.on && breaks < end ? <span className="absolute inset-y-0 right-0 bg-red-500" style={{ left: at(breaks) }} /> : null}
        <span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: at(engine.limiter) }} />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-200">
        <li className="flex items-center gap-2"><span className="h-3 w-3 bg-blue-300" />Sin daño</li>
        <li className="flex items-center gap-2"><span className="h-3.5 w-0.5 bg-white" />Corta a {format(engine.limiter)} RPM</li>
        {damage.on ? <li className="flex items-center gap-2"><span className="h-3 w-3 bg-yellow-400" />Se daña desde {format(damage.rpm)} RPM</li> : null}
        {damage.on ? <li className="flex items-center gap-2"><span className="h-3 w-3 bg-red-500" />Se rompe en menos de 1 s desde {format(breaks)} RPM</li> : null}
      </ul>
    </div>
  );
}

/** Cuándo se daña el motor, cuánto aguanta y a qué velocidad se pasa de vueltas al rebajar. */
export default function Rotura({ engine, gearbox }) {
  const { files, original, change } = usePhysics();
  const damage = damageOf(files, engine);
  const save = (values, section = 'DAMAGE', file = 'engine.ini') => change({ ...files, [file]: Object.entries(values).reduce((text, [key, value]) => setIni(text, section, key, value), files[file]) });
  const drive = files['drivetrain.ini'];
  const protection = iniNumber(drive, 'DOWNSHIFT_PROTECTION', 'ACTIVE', 0) === 1;
  const allowed = engine.limiter + iniNumber(drive, 'DOWNSHIFT_PROTECTION', 'OVERREV', 0);
  const speed = (rpm, ratio) => (Number.isFinite(rpm) ? `${format(speedAt(rpm, ratio, gearbox.final, gearbox.radius))} km/h` : '—');
  const hasTurbo = engine.turbos.length > 0;
  const off = !damage.on && !(damage.turboK > 0 && hasTurbo);
  const missing = iniValue(files['engine.ini'], 'DAMAGE', 'RPM_THRESHOLD') === undefined;
  const reset = () => ['RPM_THRESHOLD', 'RPM_DAMAGE_K', 'TURBO_BOOST_THRESHOLD', 'TURBO_DAMAGE_K'].map(key => [key, iniValue(original['engine.ini'], 'DAMAGE', key)]).filter(([, value]) => value !== undefined);
  return (
    <Card title="Cuándo se rompe el motor" actions={<div className="flex flex-wrap gap-2">{off || missing ? null : <button type="button" onClick={() => save({ RPM_DAMAGE_K: 0, ...(damage.turboK > 0 ? { TURBO_DAMAGE_K: 0 } : {}) })} className={PLAIN}>Que no se rompa</button>}{reset().some(([key, value]) => value !== iniValue(files['engine.ini'], 'DAMAGE', key)) ? <button type="button" onClick={() => save(Object.fromEntries(reset()))} className={PLAIN}>Volver al original</button> : null}</div>}>
      <Scale engine={engine} damage={damage} />
      <p className="mt-3 max-w-[75ch] text-sm text-gray-300">Acelerando, el corte frena al motor antes de que se pase. Lo que lo rompe es rebajar demasiado rápido: las ruedas lo llevan por encima del corte. El motor tiene {format(LIFE)} puntos de vida y el daño se va sumando durante toda la carrera.</p>
      {missing ? <button type="button" onClick={() => save({ RPM_THRESHOLD: engine.limiter + 200, RPM_DAMAGE_K: 1 })} className={`${PLAIN} mt-4`}>Agregar rotura por pasarse de vueltas</button> : (
        <div className="mt-3 divide-y divide-white/10 border-t border-white/15">
          <Field title="Se empieza a dañar a" help="Tiene que estar por encima del corte. Si no, se rompe solo con acelerar a fondo."><IniInput file="engine.ini" section="DAMAGE" name="RPM_THRESHOLD" label="Se empieza a dañar a" unit="RPM" /></Field>
          <Field title="Daño por pasarse" help="Puntos de vida por segundo por cada RPM de más. 0 es que nunca se rompe."><IniInput file="engine.ini" section="DAMAGE" name="RPM_DAMAGE_K" label="Daño por pasarse de vueltas" /></Field>
        </div>
      )}
      {missing ? null : (
        <div className="mt-4 grid gap-x-8 gap-y-5 lg:grid-cols-2">
          <Goal label={`Pasándose 500 RPM, que aguante`} unit="segundos" current={damage.on ? format(damage.seconds(damage.rpm + 500), 1) : 'no se rompe'} onApply={seconds => save({ RPM_DAMAGE_K: round(LIFE / (500 * seconds), 4) })} help="Calcula solo el valor de daño." />
          {damage.on ? (
            <table className="w-full text-left tabular-nums">
              <caption className="mb-1.5 text-left font-semibold text-gray-100">Cuánto aguanta el motor nuevo</caption>
              <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-1.5 font-semibold">Si se mantiene a</th><th className="font-semibold">Se rompe en</th></tr></thead>
              <tbody className="divide-y divide-white/10 text-gray-200">{OVER.map(over => <tr key={over}><td className="py-1.5">{format(damage.rpm + over)} RPM</td><td>{time(damage.seconds(damage.rpm + over))}</td></tr>)}</tbody>
            </table>
          ) : <p className="self-center text-gray-200">Así como está, el motor no se rompe por pasarse de vueltas.</p>}
        </div>
      )}

      {hasTurbo ? (
        <section className="mt-6 border-t border-white/15 pt-4">
          <h5 className="font-semibold text-white">Rotura por turbo</h5>
          <p className="mt-1 text-sm text-gray-300">El turbo llega a {format(damage.maxBoost, 2)} bar. {Number.isFinite(damage.turboSeconds) ? `Con esa presión, el motor se rompe en ${time(damage.turboSeconds)}.` : 'Con esa presión el motor no se daña.'}</p>
          {iniValue(files['engine.ini'], 'DAMAGE', 'TURBO_BOOST_THRESHOLD') === undefined ? <button type="button" onClick={() => save({ TURBO_BOOST_THRESHOLD: round(damage.maxBoost + 0.1, 2), TURBO_DAMAGE_K: 5 })} className={`${PLAIN} mt-3`}>Agregar rotura por turbo</button> : (
            <div className="mt-2 divide-y divide-white/10">
              <Field title="Se empieza a dañar con una presión de"><IniInput file="engine.ini" section="DAMAGE" name="TURBO_BOOST_THRESHOLD" label="Presión desde la que se daña" unit="bar" /></Field>
              <Field title="Daño por presión de más" help="Puntos de vida por segundo por cada bar de más."><IniInput file="engine.ini" section="DAMAGE" name="TURBO_DAMAGE_K" label="Daño por presión de turbo" /></Field>
            </div>
          )}
        </section>
      ) : null}

      <section className="mt-6 border-t border-white/15 pt-4">
        <h5 className="font-semibold text-white">A qué velocidad se pasa de vueltas al rebajar</h5>
        <div className="mt-2 relative overflow-x-auto">
          <table className="w-full min-w-[520px] text-left tabular-nums">
            <thead className="border-b border-white/15 text-sm text-blue-200"><tr><th className="py-2 pr-3 font-semibold">Si ponés</th><th className="pr-3 font-semibold">Pasa el corte a</th><th className="pr-3 font-semibold">Se daña a</th><th className="font-semibold">Se rompe en 1 s a</th>{protection ? <th className="pl-3 font-semibold">No entra desde</th> : null}</tr></thead>
            <tbody className="divide-y divide-white/10 text-gray-200">{gearbox.ratios.map((ratio, index) => <tr key={index}><th scope="row" className="py-1.5 pr-3 font-racing text-lg font-bold text-white">{index + 1}ª</th><td className="pr-3">{speed(engine.limiter, ratio)}</td><td className="pr-3">{speed(damage.on ? damage.rpm : Infinity, ratio)}</td><td>{speed(damage.breaksAt(1), ratio)}</td>{protection ? <td className="pl-3">{speed(allowed, ratio)}</td> : null}</tr>)}</tbody>
          </table>
        </div>
        <div className="mt-3 divide-y divide-white/10 border-t border-white/15">
          <Field title="Bloquear el rebaje peligroso" help="La caja no deja entrar la marcha si el motor se pasaría de vueltas.">
            <button type="button" aria-pressed={protection} onClick={() => save({ ACTIVE: protection ? 0 : 1, ...(iniValue(drive, 'DOWNSHIFT_PROTECTION', 'OVERREV') === undefined ? { DEBUG: 0, OVERREV: 200, LOCK_N: 0 } : {}) }, 'DOWNSHIFT_PROTECTION', 'drivetrain.ini')} className={PLAIN}>{protection ? 'Activado. Desactivar' : 'Desactivado. Activar'}</button>
          </Field>
          {protection ? <Field title="Cuánto se puede pasar del corte" help={`Con este valor, la marcha no entra si el motor superaría las ${format(allowed)} RPM.`}><IniInput file="drivetrain.ini" section="DOWNSHIFT_PROTECTION" name="OVERREV" label="Pasada de vueltas permitida" unit="RPM" /></Field> : null}
        </div>
      </section>
      <p className="mt-4 max-w-[75ch] text-sm text-gray-400">Los tiempos son con los daños mecánicos al 100 %. Si el servidor los tiene más bajos o apagados, el motor aguanta más o no se rompe.</p>
    </Card>
  );
}
