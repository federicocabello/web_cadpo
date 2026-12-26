// Cosas que harían que el auto no salga como se lo configuró. fix(files) devuelve los archivos corregidos.
import { engineOf, gearboxOf } from './calculos';
import { controlName } from './catalogo';
import { iniNumber, iniValue, readIni, setIni } from './datos';
import { damageOf } from './rotura';
import { fitRange, gearSets, ratioList, realRatio, setRatio, setupControls } from './setup';

const show = value => String(value).replace('.', ',');

export function checkCar(files, original) {
  const checks = [];
  const add = (id, text, fix, action) => checks.push({ id, text, fix, action });
  const drive = files['drivetrain.ini'];
  const engineFile = files['engine.ini'];
  const engine = engineOf(files);
  const gearbox = gearboxOf(files, engine);

  if (!engine.table.length) add('curva', 'No se encontró la curva de potencia que nombra engine.ini. Sin ella, las cuentas de potencia no salen.');
  else if (engine.lastRpm < engine.limiter) add('curva-corta', `La curva del motor termina en ${engine.lastRpm} RPM y el limitador está en ${engine.limiter}. Agregale un punto hasta el limitador.`);

  ['FINAL', ...gearbox.ratios.map((_, index) => `GEAR_${index + 1}`)].forEach(key => {
    const written = iniNumber(drive, 'GEARS', key);
    const real = realRatio(files, key);
    const name = key === 'FINAL' ? 'El diferencial' : `La ${key.slice(5)}ª`;
    if (!Number.isFinite(written)) { add(key, `${name} no está en drivetrain.ini.`); return; }
    if (Math.abs(written - real) < 0.0011) return;
    const where = gearSets(files).length ? 'el juego de relaciones del setup' : `la lista ${ratioList(files, key)?.file}`;
    add(key, `${name} dice ${show(written)}, pero ${where} no la tiene y el juego usa ${show(real)}.`, current => setRatio(current, key, written, original), `Usar ${show(written)}`);
  });
  gearbox.ratios.forEach((ratio, index) => { if (index && ratio >= gearbox.ratios[index - 1]) add(`orden${index}`, `La ${index + 1}ª es igual o más corta que la ${index}ª. Cada marcha tiene que tener un número más bajo que la anterior.`); });

  const up = iniNumber(drive, 'AUTO_SHIFTER', 'UP');
  if (up > engine.limiter) add('automatica', `La caja automática sube el cambio a ${up} RPM, pasado el limitador (${engine.limiter}). Nunca pasaría el cambio.`, current => ({ ...current, 'drivetrain.ini': setIni(current['drivetrain.ini'], 'AUTO_SHIFTER', 'UP', Math.round(engine.limiter * 0.98)) }), 'Corregir');
  const threshold = iniNumber(engineFile, 'DAMAGE', 'RPM_THRESHOLD');
  const damage = damageOf(files, engine);
  if (damage.on && threshold < engine.limiter) add('rotura', `El motor se empieza a dañar a ${threshold} RPM, antes del limitador (${engine.limiter}).`, current => ({ ...current, 'engine.ini': setIni(current['engine.ini'], 'DAMAGE', 'RPM_THRESHOLD', engine.limiter + 200) }), 'Corregir');
  if (Number.isFinite(damage.turboSeconds)) add('rotura-turbo', `El turbo llega a ${show(damage.maxBoost.toFixed(2))} bar y el motor se daña desde ${show(damage.boost)}. Se va a romper solo con acelerar.`, current => ({ ...current, 'engine.ini': setIni(current['engine.ini'], 'DAMAGE', 'TURBO_BOOST_THRESHOLD', Math.ceil(damage.maxBoost * 10 + 1) / 10) }), 'Corregir');
  const clutch = iniNumber(drive, 'CLUTCH', 'MAX_TORQUE');
  if (clutch < engine.peak.nm) add('embrague', `El embrague aguanta ${show(clutch)} Nm y el motor entrega ${Math.round(engine.peak.nm)}. Va a patinar.`, current => ({ ...current, 'drivetrain.ini': setIni(current['drivetrain.ini'], 'CLUTCH', 'MAX_TORQUE', Math.ceil(engine.peak.nm * 1.3 / 10) * 10) }), 'Corregir');

  readIni(files['tyres.ini']).filter(section => /^(FRONT|REAR)(_\d+)?$/.test(section.name)).forEach(({ name }) => {
    if (iniNumber(files['tyres.ini'], name, 'RIM_RADIUS') >= iniNumber(files['tyres.ini'], name, 'RADIUS')) add(`llanta${name}`, `En la goma ${iniValue(files['tyres.ini'], name, 'NAME') || name}, la llanta es igual o más grande que la goma.`);
  });

  const out = setupControls(files).filter(control => control.issue === 'range');
  if (out.length) {
    const names = [...new Set(out.map(control => controlName(control.name).split(',')[0].toLowerCase()))];
    add('rangos', `${out.length === 1 ? 'Un valor queda' : `${out.length} valores quedan`} fuera de lo que permite el setup (${names.join(', ')}). El juego los lleva al límite más cercano.`, current => out.reduce((next, control) => fitRange(next, control.name), current), 'Ampliar los rangos');
  }
  return checks;
}
