// Agregar y sacar marchas, y los finales de caja que se pueden elegir en el setup.
import { iniNumber, iniSection, iniValue, removeIni, removeSection, round, setIni, writeTable } from './datos';
import { gearSets, ratioList, realRatio, setRatio } from './setup';

const FINAL = 'FINAL_GEAR_RATIO';
const gearCount = files => iniNumber(files['drivetrain.ini'], 'GEARS', 'COUNT', 0);

/** Agrega una marcha después de la última. */
export function addGear(files, original) {
  const count = gearCount(files);
  const key = `GEAR_${count + 1}`;
  const last = `GEAR_${count}`;
  const ratio = round((realRatio(files, last) || 1) * 0.85);
  let setup = files['setup.ini'];
  const next = { ...files, 'drivetrain.ini': setIni(files['drivetrain.ini'], 'GEARS', 'COUNT', count + 1) };
  gearSets(files).forEach(({ name }) => { setup = setIni(setup, name, key, ratio); });
  // Si las otras marchas se eligen en el setup, la nueva también.
  const list = ratioList(files, last);
  if (list && !iniSection(setup, key)) {
    const shared = ratioList(files, `GEAR_${count - 1}`)?.file === list.file;
    const file = shared ? list.file : `gear_${count + 1}_cadpo.rto`;
    Object.entries({ RATIOS: file, NAME: `Gear ${count + 1}`, POS_X: iniValue(setup, last, 'POS_X') ?? 0, POS_Y: iniNumber(setup, last, 'POS_Y', 0) + 1.5, HELP: 'HELP_REAR_GEAR' }).forEach(([name, value]) => { setup = setIni(setup, key, name, value); });
    if (!shared) next[file] = writeTable('', [[`${ratio}`, ratio]], true);
  }
  if (setup !== undefined) next['setup.ini'] = setup;
  return setRatio(next, key, ratio, original);
}

/** Saca una marcha cualquiera; las de arriba bajan un lugar. */
export function removeGear(files, number) {
  const count = gearCount(files);
  let drive = setIni(files['drivetrain.ini'], 'GEARS', 'COUNT', count - 1);
  let setup = files['setup.ini'];
  const sets = gearSets(files).map(({ name }) => name);
  for (let index = number; index < count; index += 1) {
    const [key, above] = [`GEAR_${index}`, `GEAR_${index + 1}`];
    drive = setIni(drive, 'GEARS', key, iniValue(files['drivetrain.ini'], 'GEARS', above));
    // Hay juegos que no nombran todas las marchas: las que faltan salen de drivetrain.ini.
    sets.forEach(name => { if (iniValue(files['setup.ini'], name, key) !== undefined) setup = setIni(setup, name, key, iniValue(files['setup.ini'], name, above) ?? iniValue(files['drivetrain.ini'], 'GEARS', above)); });
    const list = iniValue(files['setup.ini'], above, 'RATIOS');
    // La lista del setup viaja con su marcha; si la de arriba no tenía, esta queda fija.
    if (iniSection(setup, key)) setup = list === undefined ? removeSection(setup, key) : setIni(setup, key, 'RATIOS', list);
  }
  const last = `GEAR_${count}`;
  drive = removeIni(drive, 'GEARS', last);
  sets.forEach(name => { setup = removeIni(setup, name, last); });
  if (iniSection(setup, last)) setup = removeSection(setup, last);
  return { ...files, 'drivetrain.ini': drive, ...(setup === undefined ? {} : { 'setup.ini': setup }) };
}

export const sameRatio = (a, b) => Math.abs(a - b) < 0.0005;

/** Suma finales a la lista del setup; si el auto no tenía lista, la crea con el final actual adelante. */
export function addFinals(files, ratios) {
  let next = files;
  if (!ratioList(files, 'FINAL')) {
    const current = realRatio(files, 'FINAL');
    let file = 'final.rto';
    for (let index = 2; files[file] !== undefined; index += 1) file = `final_${index}.rto`;
    let setup = files['setup.ini'] ?? '';
    const free = iniSection(setup, 'GEAR_1') || gearSets(files).length ? [0.5, 8.5] : [1, 0];
    Object.entries({ NAME: 'Final Gear Ratio', POS_X: free[0], POS_Y: free[1], HELP: 'HELP_REAR_GEAR' }).forEach(([key, value]) => { if (iniValue(setup, FINAL, key) === undefined) setup = setIni(setup, FINAL, key, value); });
    setup = setIni(setup, FINAL, 'RATIOS', file);
    next = { ...files, 'setup.ini': setup, [file]: writeTable('', [[`${current}`, current]], true) };
  }
  const { file, rows } = ratioList(next, 'FINAL');
  const all = [...rows];
  ratios.forEach(ratio => { if (ratio > 0 && !all.some(([, value]) => sameRatio(value, ratio))) all.push([`${ratio}`, ratio]); });
  return all.length === rows.length ? next : { ...next, [file]: writeTable(next[file], all, true) };
}

/** Saca un final de la lista del setup, salvo que sea el único. */
export function dropFinal(files, value) {
  const list = ratioList(files, 'FINAL');
  if (!list || list.rows.length < 2) return files;
  const at = list.rows.findIndex(([, ratio]) => sameRatio(ratio, value));
  return at < 0 ? files : saveFinals(files, list.rows.filter((_, index) => index !== at));
}

export function saveFinals(files, rows) {
  const { file } = ratioList(files, 'FINAL');
  return { ...files, [file]: writeTable(files[file], rows, true) };
}

export const finalsBetween = (from, to, count) => Array.from({ length: count }, (_, index) => round(from + ((to - from) * index) / (count - 1)));
