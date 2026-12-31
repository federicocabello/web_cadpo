import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowUpTrayIcon, CheckCircleIcon, ChevronDownIcon, ExclamationTriangleIcon, FolderOpenIcon, TrashIcon, XCircleIcon } from '@heroicons/react/24/outline';
import { adjustmentNames } from '../data/setupSections';
import { workshopApi } from '../services/api';
import { uploadVideoInChunks } from '../utils/videoUpload';
import { canPickFolder, entriesOf, packModel, pickFolder } from '../workshop3d/archivos';
import { ADMIN_BUTTON as BUTTON, ADMIN_PLAIN as PLAIN, ADMIN_STRONG as STRONG } from '../workshop3d/ui';
import { PARTS } from '../workshop3d/piezas';
import SiteToggle from './SiteToggle';
import Switch from './Switch';
import WorkshopPieces from './WorkshopPieces';

const TEXTURES = [
  ['carroceria', 'Carrocería', 'Sin textura: blanca'],
  ['vidrios', 'Vidrios', 'Siempre transparentes; se ven solo los calcos'],
  ['llantas', 'Llantas', 'Sin textura: negras'],
];
const megabytes = size => `${(size / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
const UNREADABLE = ['NotFoundError', 'NotReadableError']; // el archivo se movió, se borró o lo tiene tomado otro programa
const problem = (error, fallback) => (UNREADABLE.includes(error.name) ? 'No se pudo leer uno de los archivos. Volvé a elegir la carpeta.' : null) || error.response?.data?.error || error.message || fallback;

// Vista previa del auto: el modelo recién preparado (file) o el que ya está en el servidor (su nombre), con las llantas elegidas.
function ModelPreview({ file, rims }) {
  const container = useRef(null);
  const shown = useRef(null);
  const wanted = useRef(rims);
  useEffect(() => { wanted.current = rims; if (rims) shown.current?.setRims(rims); }, [rims]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let preview = null;
    let cancelled = false;
    import('../workshop3d/previa')
      .then(({ createPreview }) => createPreview(container.current, file, () => cancelled, wanted.current))
      .then(created => {
        if (cancelled) { created?.dispose(); return; }
        preview = created;
        shown.current = created;
        if (wanted.current) created.setRims(wanted.current); // por si se cambiaron mientras cargaba
      })
      .catch(error => { console.error('Vista previa:', error); if (!cancelled) setFailed(true); });
    return () => { cancelled = true; shown.current = null; preview?.dispose(); };
  }, [file]);
  return failed
    ? <p className="border border-racing-border p-4 text-[13px] text-gray-300">No se pudo mostrar la vista previa.</p>
    : <div ref={container} className="aspect-video w-full cursor-grab overflow-hidden border border-racing-border bg-[#20242c] active:cursor-grabbing" />;
}

// Resultado de la inspección: primero lo que falta, después lo que conviene revisar y al final lo que está bien.
const STATES = {
  falta: { Icon: XCircleIcon, color: 'text-red-300', label: 'Falta' },
  aviso: { Icon: ExclamationTriangleIcon, color: 'text-yellow-300', label: 'Para revisar' },
  ok: { Icon: CheckCircleIcon, color: 'text-emerald-400', label: 'Bien' },
};
function Inspection({ checks }) {
  const count = state => checks.filter(check => check.state === state).length;
  const worst = Object.keys(STATES).find(count);
  const { Icon, color } = STATES[worst];
  const text = {
    falta: count('falta') === 1 ? 'Falta corregir una cosa' : `Falta corregir ${count('falta')} cosas`,
    aviso: count('aviso') === 1 ? 'Se puede usar. Hay una cosa para revisar' : `Se puede usar. Hay ${count('aviso')} cosas para revisar`,
    ok: 'Está todo bien: el modelo está listo',
  }[worst];
  return (
    <section aria-label="Inspección del modelo">
      <h4 role="status" className={`flex items-center gap-2 font-racing text-lg font-bold ${color}`}><Icon className="h-6 w-6 shrink-0" />{text}</h4>
      <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
        {Object.entries(STATES).flatMap(([state, look]) => checks.filter(check => check.state === state).map(check => (
          <li key={check.title} className="flex gap-3 py-2 text-[13px] text-gray-200">
            <look.Icon className={`h-5 w-5 shrink-0 ${look.color}`} aria-label={look.label} />
            <p className="max-w-[80ch]"><strong className="text-white">{check.title}.</strong> {check.text}</p>
          </li>
        )))}
      </ul>
    </section>
  );
}

function Pick({ label, value, options, onChange, disabled }) {
  return (
    <label className="block text-[13px] font-semibold text-gray-200">{label}
      <select value={value} disabled={disabled} onChange={event => onChange(event.target.value)} className="mt-1 block min-h-10 w-full border border-white/20 bg-black/50 px-3 text-[13px] font-normal text-white focus:border-blue-300">
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

const usedFiles = files => {
  const images = files.filter(file => /\.(dds|png|jpe?g)$/i.test(file.name)).length;
  const names = files.slice(0, files.length - images).map(file => file.name);
  return [...names, images ? `${images} ${images === 1 ? 'imagen' : 'imágenes'}` : null].filter(Boolean).join(', ');
};

// Lee el modelo elegido, deja corregir qué es cada material y lo prepara para el taller.
// replace: el modelo nuevo reemplaza al que estaba, y se borra todo lo del anterior.
function ModelImporter({ car, replace, onSaved }) {
  const [model, setModel] = useState(null);
  const [roles, setRoles] = useState({});
  const [options, setOptions] = useState(null);
  const [confirmed, setConfirmed] = useState([]); // las piezas que ya se contestaron
  const [failedChecks, setFailedChecks] = useState(null);
  const [search, setSearch] = useState('');
  const tools = useRef({}); // ROLES e inspectModel: llegan con el importador, que se carga aparte
  const [result, setResult] = useState(null); // { file, packed }: el modelo para la vista previa y lo que se sube
  const [step, setStep] = useState('');
  const [message, setMessage] = useState('');

  const work = async action => {
    setMessage('');
    try { await action(); } catch (error) { console.error(error); setMessage(problem(error, 'No se pudo preparar el modelo')); } finally { setStep(''); }
  };
  const chooseFiles = event => {
    const entries = entriesOf(event.target.files);
    event.target.value = '';
    if (entries.length) read(entries);
  };
  const chooseFolder = () => work(async () => {
    const entries = await pickFolder();
    if (entries) read(entries);
  });
  const read = entries => {
    setModel(null);
    setResult(null);
    setFailedChecks(null);
    setConfirmed([]);
    setSearch('');
    work(async () => {
      setStep('Inspeccionando el modelo…');
      const [{ readModel, ROLES }, { inspectModel, suggestOptions }] = await Promise.all([import('../workshop3d/importar'), import('../workshop3d/inspeccion')]);
      let loaded;
      try { loaded = await readModel(entries); } catch (error) {
        if (!error.checks) throw error;
        setFailedChecks(error.checks);
        return;
      }
      tools.current = { ROLES, inspectModel };
      setOptions(suggestOptions(loaded));
      setRoles(Object.fromEntries(loaded.materials.map(item => [item.key, item.role])));
      setModel(loaded);
    });
  };
  const prepare = () => work(async () => {
    const { buildModel } = await import('../workshop3d/importar');
    setResult(null);
    const file = await buildModel(model, roles, options, setStep);
    setStep('Comprimiendo…');
    setResult({ file, packed: await packModel(file) });
  });
  const save = () => work(async () => {
    setStep('Subiendo…');
    const response = await uploadVideoInChunks({
      file: result.packed,
      init: data => workshopApi.initModel(car.id, data),
      sendChunk: (uploadId, data, onUploadProgress) => workshopApi.uploadModelChunk(car.id, uploadId, data, onUploadProgress),
      complete: uploadId => workshopApi.completeModel(car.id, uploadId, replace),
      onProgress: percent => setStep(`Subiendo… ${percent}%`),
    });
    setModel(null);
    setResult(null);
    onSaved(response.data.data, replace ? 'Modelo reemplazado.' : 'Modelo guardado. Ya podés mostrar este auto en el taller.');
  });

  const checks = useMemo(() => (model ? tools.current.inspectModel(model, roles, options) : failedChecks), [model, roles, options, failedChecks]);
  const blocked = Boolean(checks?.some(check => check.state === 'falta'));
  const choose = values => { setOptions(current => ({ ...current, ...values })); setResult(null); };
  // Lo que se contesta en las preguntas. Confirmar sin cambiar nada no obliga a preparar de nuevo.
  const answer = (change, done) => {
    if (change.options) setOptions(change.options);
    if (change.roles) setRoles(change.roles);
    if (change.options || change.roles) setResult(null);
    setConfirmed(done);
  };
  const waiting = PARTS.length - confirmed.length;
  const pieces = options ? Object.entries(options.pieces).filter(([name]) => name.toLowerCase().includes(search.trim().toLowerCase())).sort(([a, x], [b, y]) => Boolean(y) - Boolean(x) || a.localeCompare(b, 'es')) : [];
  const materials = model?.materials || [];
  const busy = Boolean(step);
  const input = 'sr-only';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {canPickFolder()
          ? <button type="button" disabled={busy} onClick={chooseFolder} className={PLAIN}><FolderOpenIcon className="h-5 w-5" />Elegir carpeta del mod</button>
          : <label className={`${PLAIN} focus-within:border-blue-300`}><FolderOpenIcon className="h-5 w-5" />Elegir carpeta del mod<input type="file" webkitdirectory="" disabled={busy} onChange={chooseFiles} className={input} /></label>}
        <label className={`${PLAIN} focus-within:border-blue-300`}><ArrowUpTrayIcon className="h-5 w-5" />Elegir archivos (KN5 o FBX)<input type="file" multiple accept=".kn5,.fbx,.ini,.acd,.lut,.rto,.dds,.png,.jpg,.jpeg" disabled={busy} onChange={chooseFiles} className={input} /></label>
      </div>
      <p className="max-w-[80ch] text-[13px] leading-relaxed text-gray-400">Lo más cómodo es la carpeta del mod: de ahí se leen solo el modelo y los datos de la carpeta data. Skins, sonidos y animaciones no se tocan. Todo se prepara en tu computadora y a la web sube un único archivo con lo que se ve. Antes de prepararlo se revisa que esté todo: las ruedas tienen que llamarse WHEEL_LF, WHEEL_RF, WHEEL_LR y WHEEL_RR, y el capot, la trompa y el baúl tienen que ser piezas separadas. Las demás las reconozco si el nombre lo dice (CAPOT, TROMPA, BAUL, LLANTA, GOMA, CARROCERIA, VIDRIO) y después te pregunto una por una si están bien.</p>
      {step ? <p role="status" className="flex items-center gap-3 text-[13px] text-blue-200"><span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-transparent" />{step}</p> : null}
      {message ? <p role="alert" className="border border-red-400/40 bg-red-500/10 p-3 text-[13px] text-red-200">{message}</p> : null}

      {failedChecks ? <div className="border border-red-400/30 bg-red-500/5 p-4"><Inspection checks={failedChecks} /><p className="mt-3 text-[13px] text-gray-300">Corregilo en el modelo y volvé a elegir la carpeta.</p></div> : null}
      {model ? (
        <div className="space-y-5 border border-blue-300/25 bg-blue-400/5 p-4">
          <WorkshopPieces model={model} roles={roles} options={options} confirmed={confirmed} busy={busy} onChange={answer} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Pick label="Motor" value={options.engine} disabled={busy} onChange={engine => choose({ engine })} options={[['adelante', 'Adelante'], ['atras', 'Atrás']]} />
            <Pick label="Tracción" value={options.drive} disabled={busy} onChange={drive => choose({ drive })} options={[['delantera', 'Delantera'], ['trasera', 'Trasera']]} />
            {model.rims.length ? <Pick label="Llantas que se ven" value={options.rim} disabled={busy} onChange={rim => choose({ rim })} options={model.rims.map(name => [name, name])} /> : null}
            {options.variants.length > 1 ? <Pick label="Trompa que se usa" value={options.variant} disabled={busy} onChange={variant => choose({ variant })} options={options.variants.map(id => [id, `TROMPA${id}`])} /> : null}
          </div>
          <Inspection checks={checks} />
          <p className="text-[13px] text-gray-400">Archivos leídos: {usedFiles(model.files)}.</p>
          <details>
            <summary className="cursor-pointer text-[13px] font-semibold text-blue-200">Piezas que se abren ({Object.values(options.pieces).filter(Boolean).length})</summary>
            <p className="mt-2 max-w-[80ch] text-[13px] text-gray-400">La lista completa, por nombre. Todo lo marcado se mueve junto.</p>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar una pieza" aria-label="Buscar una pieza" className="mt-3 min-h-10 w-full max-w-sm border border-white/20 bg-black/50 px-3 text-[13px] text-white placeholder:text-gray-500 focus:border-blue-300" />
            <div className="mt-3 grid max-h-80 gap-x-6 gap-y-1 overflow-y-auto pr-2 md:grid-cols-2">
              {pieces.map(([name, place]) => (
                <label key={name} className="flex items-center justify-between gap-3 text-[13px] text-gray-300">
                  <span className="min-w-0 truncate" title={name}>{name}</span>
                  <select value={place} disabled={busy} onChange={event => choose({ pieces: { ...options.pieces, [name]: event.target.value } })} className={`shrink-0 border bg-black/50 px-2 py-1.5 text-[13px] ${place ? 'border-blue-300/50 text-blue-100' : 'border-white/15 text-gray-300'}`}>
                    <option value="">Queda fija</option>
                    <option value="adelante">Se abre adelante</option>
                    <option value="atras">Se abre atrás</option>
                  </select>
                </label>
              ))}
              {pieces.length ? null : <p className="text-[13px] text-gray-400">No hay piezas con ese nombre.</p>}
            </div>
          </details>
          <details>
            <summary className="cursor-pointer text-[13px] font-semibold text-blue-200">Qué es cada material ({materials.length})</summary>
            <p className="mt-2 text-[13px] text-gray-400">Ya viene marcado según los nombres del mod. Corregí lo que haga falta.</p>
            <div className="mt-3 grid max-h-80 gap-x-6 gap-y-1 overflow-y-auto pr-2 md:grid-cols-2">
              {materials.map(item => (
                <label key={item.key} className="flex items-center justify-between gap-3 text-[13px] text-gray-300">
                  <span className="min-w-0 truncate" title={item.name}>{item.name}</span>
                  <select value={roles[item.key]} disabled={busy} onChange={event => { setRoles(current => ({ ...current, [item.key]: event.target.value })); setResult(null); }} className={`shrink-0 border bg-black/50 px-2 py-1.5 text-[13px] ${roles[item.key] === 'otros' ? 'border-white/15 text-gray-300' : 'border-blue-300/50 text-blue-100'}`}>
                    {Object.entries(tools.current.ROLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </details>
          {result ? <><ModelPreview file={result.file} /><p className="text-[13px] text-gray-400">A la web sube solo este modelo: {megabytes(result.packed.size)}. Arrastrá para mirarlo de todos lados.</p></> : null}
          {waiting ? <p className="text-[13px] text-yellow-200">{waiting === 1 ? 'Falta confirmar una pieza' : `Falta confirmar ${waiting} piezas`} para poder prepararlo.</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || blocked || waiting > 0} onClick={prepare} className={result ? PLAIN : STRONG}>{result ? 'Volver a preparar' : 'Preparar y ver'}</button>
            {result ? <button type="button" disabled={busy || blocked} onClick={save} className={STRONG}>Guardar modelo</button> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Las texturas llegan cifradas, igual que en el taller: no hay una dirección para ponerle a una imagen.
function TextureView({ file, label, className }) {
  const canvas = useRef(null);
  useEffect(() => { import('../workshop3d/boveda').then(({ paintImage }) => paintImage(file, canvas.current)).catch(error => console.error('Textura:', error)); }, [file]);
  return <canvas ref={canvas} role="img" aria-label={label} className={className} />;
}

// Las llantas que se ven en el taller, entre los juegos que trae el modelo subido. Se guarda al elegir.
function RimPicker({ car, busy, onPick }) {
  const [watching, setWatching] = useState(false);
  return (
    <fieldset className="py-3">
      <legend className="sr-only">Llantas del {car.marca} {car.modelo}</legend>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h4 aria-hidden="true" className="text-[13px] font-semibold text-white">Llantas que se ven</h4>
        <Switch on={watching} label={`Ver las llantas en el ${car.marca} ${car.modelo}`} texts={['Viendo el auto', 'Ver en el auto']} onChange={setWatching} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {car.juegos_llantas.map(name => (
          <label key={name} className={`flex min-h-9 cursor-pointer items-center border px-3 text-xs font-semibold transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-200 ${car.juego_llantas === name ? 'border-blue-300 bg-blue-300 text-black' : 'border-white/20 bg-black/50 text-gray-200 hover:border-blue-300'} ${busy ? 'opacity-60' : ''}`}>
            <input type="radio" name={`llantas-${car.id}`} checked={car.juego_llantas === name} disabled={busy} onChange={() => onPick(name)} className="sr-only" />{name}
          </label>
        ))}
      </div>
      {car.texturas.llantas ? <p className="mt-2 text-[13px] text-yellow-200">Este auto tiene una textura de llantas cargada. Si no coincide con las nuevas, cambiala o quitala en Modelo y texturas.</p> : null}
      {watching ? <div className="mt-3 max-w-3xl"><ModelPreview file={`auto/${car.id}/completo`} rims={car.juego_llantas} /></div> : null}
    </fieldset>
  );
}

// Un auto del campeonato: el interruptor lo muestra o lo oculta, y Gestionar abre todo lo demás.
function CarRow({ car, visible, saving, onVisible, onChange }) {
  const [busy, setBusy] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [open, setOpen] = useState(false);
  const panel = useId();
  const [message, setMessage] = useState('');
  const run = async (name, action, done) => {
    setBusy(name);
    setMessage('');
    try { onChange((await action()).data.data); setMessage(done); } catch (error) { setMessage(problem(error, 'No se pudo guardar')); } finally { setBusy(''); }
  };
  const setTexture = (type, event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    run(type, async () => {
      const { prepareTexture } = await import('../workshop3d/texturas');
      const data = new FormData();
      data.append('imagen', await prepareTexture(file, type));
      return workshopApi.setTexture(car.id, type, data);
    }, 'Textura guardada.');
  };
  return (
    <li className="border border-racing-border bg-black/20 px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-44 items-center gap-3">
          {car.logo ? <img src={car.logo} alt="" className={`h-7 w-7 shrink-0 object-contain ${visible ? '' : 'opacity-50'}`} /> : null}
          <div className="min-w-0">
            <h4 className={`truncate font-racing text-base font-bold ${visible ? 'text-white' : 'text-gray-300'}`}>{car.marca} {car.modelo}</h4>
            {car.archivo ? null : <p className="text-xs text-yellow-300">Falta el modelo 3D</p>}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <button type="button" aria-expanded={open} aria-controls={panel} aria-label={`${car.archivo ? 'Gestionar' : 'Subir modelo del'} ${car.marca} ${car.modelo}`} onClick={() => setOpen(current => !current)} className={`${PLAIN} ${open ? '!border-blue-300 !text-white' : ''}`}>{car.archivo ? 'Gestionar' : 'Subir modelo'}<ChevronDownIcon className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} /></button>
          <Switch on={visible} label={`Mostrar el ${car.marca} ${car.modelo} en el taller`} disabled={!car.archivo || saving} onChange={onVisible} />
        </div>
      </div>
      {message ? <p role="status" className="py-1 text-[13px] text-gray-200">{message}</p> : null}
      {open ? (
        <div id={panel} className="mt-2 divide-y divide-white/10 border-t border-white/10">
          {car.archivo && !replacing ? (
            <div className="flex items-center justify-between gap-4 py-2">
              <h4 className="text-[13px] font-semibold text-white">Sacar la trompa o levantar el capot</h4>
              <Switch on={car.abre_adelante} label={`Sacar la trompa o levantar el capot del ${car.marca} ${car.modelo}`} texts={['Sí', 'No']} disabled={Boolean(busy)} onChange={checked => run('adelante', () => workshopApi.setFrontOpening(car.id, checked), checked ? 'En el taller, la trompa se saca o el capot se levanta.' : 'En el taller, la trompa o el capot quedan puestos.')} />
            </div>
          ) : null}
          {car.juegos_llantas?.length && !replacing ? <RimPicker car={car} busy={Boolean(busy)} onPick={name => run('llantas', () => workshopApi.setRims(car.id, name), `En el taller se ven las llantas ${name}.`)} /> : null}
          {car.archivo && !replacing ? (
            <div className="grid gap-3 py-3 md:grid-cols-3">
              {TEXTURES.map(([type, name, empty]) => (
                <div key={type} className="border border-white/10 p-3">
                  <h4 className="text-[13px] font-semibold text-white">Textura de {name.toLowerCase()}</h4>
                  {car.texturas[type]
                    ? <TextureView key={car.texturas[type]} file={`auto/${car.id}/${type}`} label={`Textura de ${name.toLowerCase()}`} className="mt-2 aspect-video w-full bg-[repeating-conic-gradient(#3f3f46_0_25%,#27272a_0_50%)] bg-[length:16px_16px] object-contain" />
                    : <p className="mt-2 text-[13px] text-gray-400">{empty}</p>}
                  {type === 'llantas' && !car.juegos_llantas?.length ? <p className="mt-2 text-[13px] text-gray-400">Este modelo tiene un solo juego de llantas. Si el mod trae varios, reemplazá el modelo una vez y después las cambiás desde acá.</p> : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <label className={`${PLAIN} focus-within:border-blue-300`}>{busy === type ? 'Guardando…' : car.texturas[type] ? 'Cambiar' : 'Subir textura'}<input type="file" accept=".dds,.png,.jpg,.jpeg,.webp" disabled={Boolean(busy)} onChange={event => setTexture(type, event)} className="sr-only" /></label>
                    {car.texturas[type] ? <button type="button" disabled={Boolean(busy)} onClick={() => run(type, () => workshopApi.removeTexture(car.id, type), 'Textura quitada.')} className={`${PLAIN}`}>Quitar</button> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {car.archivo && !replacing ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <h4 className="text-[13px] font-semibold text-white">Modelo 3D</h4>
              <button type="button" disabled={Boolean(busy)} onClick={() => { setReplacing(true); setMessage(''); }} className={PLAIN}><ArrowPathIcon className="h-4 w-4" />Reemplazar el modelo</button>
            </div>
          ) : null}
          {replacing ? (
            <div className="my-3 flex flex-wrap items-center justify-between gap-3 border border-yellow-300/30 bg-yellow-300/5 p-4">
              <p className="max-w-[80ch] flex-1 basis-80 text-[13px] text-gray-200"><strong className="text-white">Vas a reemplazar el {car.marca} {car.modelo}.</strong> Elegí el mod nuevo. Al guardarlo se borran el modelo anterior y sus texturas, y el auto empieza de cero. Hasta entonces sigue el que está.</p>
              <button type="button" onClick={() => setReplacing(false)} className={PLAIN}>Cancelar</button>
            </div>
          ) : null}
          {replacing || !car.archivo ? <div className="py-3"><ModelImporter car={car} replace={replacing} onSaved={(data, text) => { setReplacing(false); onChange(data); setMessage(text); }} /></div> : null}
        </div>
      ) : null}
    </li>
  );
}

function UploadedModel({ item, group, onRemoved }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try { onRemoved((await workshopApi.removeModel(item.id)).data.data, `${item.nombre}: eliminado.`); }
    catch (failure) { setError(problem(failure, 'No se pudo eliminar')); setBusy(false); }
  };
  const details = [
    megabytes(item.tamano),
    item.subido ? `subido el ${new Date(item.subido).toLocaleDateString('es-AR')}` : null,
    item.texturas.length ? `${item.texturas.length} ${item.texturas.length === 1 ? 'textura propia' : 'texturas propias'}` : null,
  ].filter(Boolean).join(' · ');
  const others = item.campeonatos.filter(({ nombre }) => nombre !== group).map(({ nombre, visible }) => (visible ? nombre : `${nombre} (oculto)`)).join(', ');
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {item.logo ? <img src={item.logo} alt="" className="h-9 w-9 shrink-0 object-contain" /> : null}
        <div className="min-w-0 flex-1 basis-56">
          <h5 className="font-racing text-lg font-bold text-white">{item.nombre}</h5>
          <p className="text-[13px] text-gray-400">{details}</p>
          <p className={`text-[13px] ${!item.archivo || item.falta ? 'text-yellow-300' : 'text-gray-300'}`}>
            {!item.archivo ? 'Archivos sueltos que ya no se usan.' : item.falta ? 'El archivo no está en el servidor: subilo de nuevo o eliminalo.' : others ? `También en ${others}` : null}
          </p>
        </div>
        {asking ? null : <button type="button" onClick={() => setAsking(true)} aria-label={`Eliminar ${item.nombre}`} className={`${PLAIN} hover:!border-red-400 hover:!text-red-300`}><TrashIcon className="h-5 w-5" />Eliminar</button>}
      </div>
      {asking ? (
        <div role="group" aria-label={`Confirmar que se elimina ${item.nombre}`} className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-red-400/40 bg-red-500/10 p-4">
          <p className="max-w-[70ch] flex-1 basis-64 text-[13px] text-gray-200"><strong className="text-white">¿Eliminar {item.nombre}?</strong> Se borran del servidor el modelo y sus texturas{item.campeonatos.length ? `, y el auto deja de verse en ${item.campeonatos.map(({ nombre }) => nombre).join(' y ')}` : ''}. No se puede deshacer: para volver a usarlo hay que subir el mod otra vez.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" autoFocus disabled={busy} onClick={() => { setAsking(false); setError(''); }} className={PLAIN}>Cancelar</button>
            <button type="button" disabled={busy} onClick={remove} className={`${BUTTON} border-red-500 bg-red-600 text-white hover:bg-red-500`}><TrashIcon className="h-5 w-5" />{busy ? 'Eliminando…' : 'Sí, eliminar'}</button>
          </div>
          {error ? <p role="alert" className="basis-full text-[13px] text-red-200">{error}</p> : null}
        </div>
      ) : null}
    </li>
  );
}

// Un grupo por campeonato. Un auto marcado en varios aparece en cada uno; los que no están en ninguno van al final.
function byChampionship(models) {
  const groups = new Map();
  models.forEach(item => item.campeonatos.forEach(({ nombre, visible }) => {
    if (!groups.has(nombre)) groups.set(nombre, { nombre, visible, items: [] });
    groups.get(nombre).items.push(item);
  }));
  const loose = models.filter(item => !item.campeonatos.length);
  return [...[...groups.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })), ...(loose.length ? [{ nombre: 'Sin campeonato', visible: true, items: loose }] : [])];
}

// Todos los modelos que ocupan lugar en el servidor, aunque su campeonato ya haya terminado. Arranca plegada.
function UploadedModels({ championships, onChange }) {
  const [models, setModels] = useState(null);
  const [failed, setFailed] = useState('');
  const [message, setMessage] = useState('');
  // Cada cambio de abajo (subir, reemplazar, marcar) actualiza la lista.
  useEffect(() => {
    let active = true;
    workshopApi.getModels()
      .then(({ data }) => { if (active) { setModels(data.data); setFailed(''); } })
      .catch(error => { if (active) setFailed(problem(error, 'No se pudieron leer los modelos subidos.')); });
    return () => { active = false; };
  }, [championships]);
  return (
    <details className="group card-glass opacity-70 transition-opacity duration-150 open:opacity-100 focus-within:opacity-100 hover:opacity-100">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200 sm:px-6 [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon className="h-5 w-5 shrink-0 -rotate-90 text-blue-300 transition-transform duration-150 group-open:rotate-0" aria-hidden="true" />
        <h3 className="font-racing text-lg font-bold text-white">Modelos subidos</h3>
        {models?.length ? <span className="text-[13px] text-gray-400">{models.length === 1 ? '1 auto' : `${models.length} autos`} · {megabytes(models.reduce((total, item) => total + item.tamano, 0))}</span> : null}
        {failed ? <span className="text-[13px] text-red-200">No se pudieron leer</span> : null}
      </summary>
      <div className="px-5 pb-5 sm:px-6">
      {failed ? <p role="alert" className="mt-3 text-[13px] text-red-200">{failed}</p> : null}
      {message ? <p role="status" className="mt-3 text-[13px] text-emerald-300">{message}</p> : null}
      {models && !models.length ? <p className="mt-3 text-[13px] text-gray-300">Todavía no hay modelos. Se suben desde cada auto, en su campeonato.</p> : null}
      {models?.length ? byChampionship(models).map(group => (
          <section key={group.nombre} className="mt-5 first:mt-2">
            <h4 className="flex flex-wrap items-baseline gap-x-3 border-b border-blue-300/40 pb-2 font-racing text-base font-bold text-blue-200">
              {group.nombre}
              <span className="font-sans text-[13px] font-normal text-gray-400">{group.items.length === 1 ? '1 auto' : `${group.items.length} autos`}{group.visible ? '' : ' · oculto en la web'}</span>
            </h4>
            <ul className="divide-y divide-white/10">{group.items.map(item => <UploadedModel key={item.id} item={item} group={group.nombre} onRemoved={(data, text) => { setModels(current => current.filter(model => model.id !== item.id)); setMessage(text); onChange(data); }} />)}</ul>
          </section>
        )) : null}
      </div>
    </details>
  );
}

function ChampionshipCard({ item, onChange }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const shown = item.autos.filter(car => car.visible).map(car => car.id);
  const save = async values => {
    setSaving(true);
    setMessage('');
    try { onChange((await workshopApi.saveChampionship(item.id, { visible: item.visible, autos: shown, ...values })).data.data); setMessage('Guardado.'); }
    catch (error) { setMessage(problem(error, 'No se pudo guardar')); } finally { setSaving(false); }
  };
  const changeSound = async (action, done) => {
    setSaving(true);
    setMessage('');
    try { onChange((await action()).data.data); setMessage(done); } catch (error) { setMessage(problem(error, 'No se pudo guardar el sonido')); } finally { setSaving(false); }
  };
  const uploadSound = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    const data = new FormData();
    data.append('sonido', file);
    changeSound(() => workshopApi.setSound(item.id, data), 'Sonido guardado.');
  };
  return (
    <section className={`card-glass p-4 sm:p-5 ${item.visible ? 'border-emerald-400/40' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="font-racing text-lg font-bold text-white">{item.categoria} · T{item.temporada}</h3>
          <p className="text-[13px] text-gray-400">{item.visible ? `${shown.length} de ${item.autos.length} autos a la vista` : 'Este campeonato no aparece en el taller'}</p>
        </div>
        <Switch on={item.visible} label={`Mostrar ${item.categoria} en el taller`} disabled={saving} onChange={visible => save({ visible })} />
      </div>
      {item.visible && !shown.length ? <p className="mt-3 flex gap-2 text-[13px] text-yellow-300"><ExclamationTriangleIcon className="h-5 w-5 shrink-0" />Prendé al menos un auto: sin autos el campeonato no aparece.</p> : null}
      {message ? <p role="status" className="mt-3 text-[13px] text-gray-200">{message}</p> : null}
      <details open={item.visible} className="mt-3">
        <summary className="cursor-pointer text-[13px] font-semibold text-blue-200">Autos ({item.autos.length})</summary>
        <ul className="mt-2 space-y-2">
          {item.autos.map(car => <CarRow key={car.id} car={car} visible={car.visible} saving={saving} onChange={onChange} onVisible={checked => save({ autos: checked ? [...shown, car.id] : shown.filter(id => id !== car.id) })} />)}
        </ul>
      </details>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/10 pt-3">
        <div className="min-w-0 flex-1 basis-60">
          <h4 className="text-[13px] font-semibold text-white">Sonido del motor</h4>
          <p className="truncate text-[13px] text-gray-400">{item.sonido ? item.sonido_nombre || 'MP3 cargado' : 'Sin sonido: el rodillo se ve, pero no suena. MP3 de hasta 8 MB.'}</p>
        </div>
        <label className={`${PLAIN} focus-within:border-blue-300`}><ArrowUpTrayIcon className="h-5 w-5" />{item.sonido ? 'Cambiar MP3' : 'Subir MP3'}<input type="file" accept=".mp3,audio/mpeg" disabled={saving} onChange={uploadSound} className="sr-only" /></label>
        {item.sonido ? <button type="button" disabled={saving} onClick={() => changeSound(() => workshopApi.removeSound(item.id), 'Sonido quitado.')} className={PLAIN}>Quitar</button> : null}
      </div>
      <p className="mt-2 max-w-[90ch] text-xs text-gray-400">{item.ajustes.length ? `Ajustes liberados: ${item.ajustes.map(id => adjustmentNames[id]).join(', ')}.` : 'Sin ajustes liberados. Marcalos en Formularios, en Ajustes liberados en el mod.'}</p>
    </section>
  );
}

// Administración → Taller: si la sección se ve, qué campeonatos y autos entran, y el modelo y las texturas de cada auto.
export default function WorkshopAdmin() {
  const [championships, setChampionships] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    workshopApi.getAdmin().then(({ data }) => { if (active) setChampionships(data.data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return (
    <div className="space-y-4">
      <SiteToggle compact settingKey="taller" title="Taller en la web" description="Muestra u oculta el botón Taller del menú, la sección del inicio y la página." />
      {failed ? <p role="alert" className="card-glass p-5 text-[13px] text-red-200">No se pudieron leer los campeonatos del taller.</p> : null}
      {championships ? <UploadedModels championships={championships} onChange={setChampionships} /> : null}
      {championships && !championships.length ? <p className="card-glass p-5 text-[13px] text-gray-300">No hay campeonatos por correr con formulario cargado.</p> : null}
      {championships?.map(item => <ChampionshipCard key={item.id} item={item} onChange={setChampionships} />)}
    </div>
  );
}
