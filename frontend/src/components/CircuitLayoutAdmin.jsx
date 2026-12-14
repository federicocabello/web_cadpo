import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUturnLeftIcon, CheckCircleIcon, DocumentArrowUpIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { circuitsApi } from '../services/api';
import { buildLine, forgetCircuitLine, mapDirection, mapPoint, sectionPath, SECTOR_COLORS } from '../utils/circuitLine';
import { buildTrackData, completeTrackData, matchDrawing, readDrawing, readText } from '../utils/trackFiles';

const loadDrawing = url => new Promise(resolve => {
  if (!url) { resolve(null); return; }
  const image = new Image();
  image.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      resolve(readDrawing(context.getImageData(0, 0, canvas.width, canvas.height)));
    } catch { resolve(null); }
  };
  image.onerror = () => resolve(null);
  image.src = url;
});

const SECTOR_GAP = 0.02; // separación mínima entre cortes, como fracción de la vuelta

function FileSlot({ name, path, detail, file, disabled, accept, onPick }) {
  const inputRef = useRef(null);
  const Icon = file ? CheckCircleIcon : DocumentArrowUpIcon;
  return <div><button type="button" disabled={disabled} onClick={() => inputRef.current.click()} className={`flex h-full w-full items-start gap-3 border p-3 text-left transition disabled:opacity-50 ${file ? 'border-emerald-500/60 bg-emerald-500/5' : 'border-racing-border hover:border-white'}`}>
    <Icon className={`h-6 w-6 shrink-0 ${file ? 'text-emerald-400' : 'text-gray-400'}`}/>
    <span className="min-w-0"><span className="block font-bold text-white">{name}</span><span className="block text-sm text-gray-400">{detail}</span><span className="block break-all text-xs text-gray-500">{file ? `Elegido: ${file.name}` : path}</span></span>
  </button><input ref={inputRef} type="file" accept={accept} className="hidden" aria-label={name} onChange={event => { const picked = event.target.files[0]; event.target.value = ''; if (picked) onPick(picked); }}/></div>;
}

function LayoutPreview({ data }) {
  const line = useMemo(() => buildLine(data), [data]);
  const unit = Math.max(line.box.width, line.box.height) / 100;
  const pad = unit * 9;
  const start = mapPoint(line, 0);
  const sections = line.sectors.length ? line.sectors : [{ n: 0, from: 0, to: 1 }];
  return <svg viewBox={`${line.box.x - pad} ${line.box.y - pad} ${line.box.width + pad * 2} ${line.box.height + pad * 2}`} className="h-full w-full" role="img" aria-label="Vista previa del recorrido">
    {sections.map((sector, index) => <path key={sector.n} d={sectionPath(line, sector.from, sector.to)} fill="none" stroke={line.sectors.length ? SECTOR_COLORS[index % SECTOR_COLORS.length] : '#fff'} strokeWidth={unit * 2.2} strokeLinejoin="round"/>)}
    <path d={`M${unit * 4} 0L${-unit * 2} ${unit * 2.6}L${-unit * 2} ${-unit * 2.6}Z`} fill="#fff" stroke="#000" strokeWidth={unit * 0.5} transform={`translate(${start.x} ${start.y}) rotate(${(mapDirection(line, 0) * 180) / Math.PI})`}/>
    {line.corners.map(corner => {
      const point = mapPoint(line, corner.apex);
      const angle = mapDirection(line, corner.apex);
      const side = corner.dir === 'D' ? 1 : -1;
      return <g key={corner.n} transform={`translate(${point.x + Math.sin(angle) * side * unit * 5} ${point.y - Math.cos(angle) * side * unit * 5})`}><circle r={unit * 2.2} fill="#0a0a0a" stroke="#777" strokeWidth={unit * 0.25}/><text textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={unit * 2.8} fontWeight="700">{corner.n}</text></g>;
    })}
  </svg>;
}

const SECTOR_NOTES = {
  archivo: '',
  anterior: 'Los archivos elegidos no traen los sectores: dejé los que ya tenía este circuito. Revisalos si cambió el trazado.',
  partes: 'Los archivos elegidos no traen los sectores: puse tres partes iguales. Movelas hasta donde corta cada uno.',
};

// Carga del recorrido interactivo de un circuito a partir de dos archivos de la variante de Assetto Corsa:
// fast_lane.ai (dibujo) y sections.ini (curvas y sectores).
// Los archivos se leen en el navegador: al servidor solo viaja el recorrido ya convertido.
export default function CircuitLayoutAdmin({ circuit, onClose, onLayoutChange }) {
  const [files, setFiles] = useState({ ai: null, sections: null });
  const [sectorNote, setSectorNote] = useState('');
  const [auto, setAuto] = useState(null);
  const [data, setData] = useState(null);
  const [stored, setStored] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('Buscando el recorrido actual...');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    forgetCircuitLine(circuit.id);
    circuitsApi.getLayout(circuit.id)
      .then(response => { if (active && response.data.data) { setStored(response.data.data); setData(response.data.data); } })
      .catch(() => { if (active) setError('No se pudo consultar el recorrido guardado.'); })
      .finally(() => { if (active) setBusy(''); });
    return () => { active = false; };
  }, [circuit.id]);

  useEffect(() => {
    const handleKeyboard = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKeyboard);
    return () => window.removeEventListener('keydown', handleKeyboard);
  }, [onClose]);

  const handleFile = async changes => {
    const next = { ...files, ...changes };
    setFiles(next); setError(''); setMessage('');
    if (!next.ai) { setMessage('Ahora elegí también fast_lane.ai para calcular el recorrido.'); return; }
    setBusy('Calculando el recorrido...');
    try {
      const sections = next.sections ? await readText(next.sections) : '';
      const track = await buildTrackData({ ai: next.ai, sections }, { pista: circuit.nombre, variante: circuit.variante || '' });
      const drawing = await loadDrawing(circuit.trazado);
      const match = drawing ? matchDrawing(drawing, track) : { giro: 0, error: null };
      // Al sumar los nombres se conserva lo que ya se ajustó; con otro trazado, lo que estaba guardado.
      const completed = completeTrackData({ ...track, giro: match.giro }, changes.ai ? stored : data);
      if (changes.ai || completed.sectorSource === 'archivo') setSectorNote(SECTOR_NOTES[completed.sectorSource]);
      setAuto(match); setData(completed.data); setDirty(true);
    } catch (readError) {
      if (changes.ai) setFiles({ ...next, ai: null });
      setError(readError.message || 'No se pudo leer el archivo.');
    } finally {
      setBusy('');
    }
  };

  const change = changes => { setData(current => ({ ...current, ...changes })); setDirty(true); setMessage(''); };

  const moveSector = (index, value) => {
    const cuts = data.sectores;
    const min = (cuts[index - 1] || 0) + SECTOR_GAP;
    const max = (cuts[index + 1] ?? 1) - SECTOR_GAP;
    change({ sectores: cuts.map((cut, i) => (i === index ? Number(Math.min(max, Math.max(min, value)).toFixed(4)) : cut)) });
  };

  const save = async () => {
    setError(''); setMessage(''); setBusy('Guardando...');
    try {
      const response = await circuitsApi.saveLayout(circuit.id, data);
      forgetCircuitLine(circuit.id);
      setStored(response.data.data); setData(response.data.data); setDirty(false);
      setMessage('Recorrido guardado. Ya se ve en la web, sin compilar.');
      onLayoutChange?.(true);
    } catch (saveError) {
      setError(saveError.response?.data?.error || 'No se pudo guardar el recorrido.');
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!window.confirm('¿Quitar el recorrido cargado de este circuito?')) return;
    setError(''); setMessage(''); setBusy('Quitando...');
    try {
      await circuitsApi.removeLayout(circuit.id);
      forgetCircuitLine(circuit.id);
      setStored(null); setData(null); setAuto(null); setFiles({ ai: null, sections: null }); setSectorNote(''); setDirty(false);
      setMessage('Recorrido quitado.');
      onLayoutChange?.(false);
    } catch (removeError) {
      setError(removeError.response?.data?.error || 'No se pudo quitar el recorrido.');
    } finally {
      setBusy('');
    }
  };

  return createPortal(<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="circuit-layout-title">
    <section className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden border border-racing-border bg-racing-dark">
      <header className="flex items-center justify-between gap-3 border-b border-racing-border px-4 py-3">
        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-racing-red">Recorrido interactivo</p><h2 id="circuit-layout-title" className="truncate font-racing text-xl font-bold text-white">{circuit.nombre}{circuit.variante ? ` · ${circuit.variante}` : ''}</h2></div>
        <button type="button" onClick={onClose} className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-racing-border text-gray-300 hover:border-racing-red hover:text-racing-red" aria-label="Cerrar"><XMarkIcon className="h-5 w-5"/></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <FileSlot name="fast_lane.ai" path={'variante\\ai\\fast_lane.ai'} detail="El dibujo del circuito." accept=".ai" file={files.ai} disabled={Boolean(busy)} onPick={ai => handleFile({ ai })}/>
          <FileSlot name="sections.ini" path={'variante\\data\\sections.ini'} detail="Las curvas y los sectores." accept=".ini" file={files.sections} disabled={Boolean(busy)} onPick={sections => handleFile({ sections })}/>
        </div>
        {busy ? <p className="text-sm text-yellow-300" role="status">{busy}</p> : null}
        {error ? <p className="border-l-2 border-racing-red bg-racing-red/10 px-3 py-2 text-sm text-red-200" role="alert">{error}</p> : null}
        {message ? <p className="border-l-2 border-emerald-400 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200" role="status">{message}</p> : null}
        {auto && dirty && auto.error > 2.4 ? <p className="border-l-2 border-yellow-400 bg-yellow-400/10 px-3 py-2 text-sm text-yellow-100">Este recorrido no se parece al trazado cargado. Revisá que sea la pista y la variante correctas.</p> : null}
        {data ? <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-3">
            <div className="relative aspect-[4/3] border border-racing-border bg-black"><div className="absolute inset-0"><LayoutPreview data={data}/></div></div>
            <div className="flex items-center gap-3"><label htmlFor="circuit-layout-rotation" className="text-sm text-gray-400">Giro</label><input id="circuit-layout-rotation" type="range" min="0" max="359.5" step="0.5" value={data.giro} onChange={event => change({ giro: Number(event.target.value) })} className="min-w-0 flex-1 accent-racing-red"/><span className="w-12 text-right text-sm tabular-nums text-white">{Math.round(data.giro)}°</span>{auto ? <button type="button" onClick={() => change({ giro: auto.giro })} className="text-gray-400 hover:text-white" aria-label="Volver al giro automático" title="Volver al giro automático"><ArrowUturnLeftIcon className="h-5 w-5"/></button> : null}</div>
            <p className="text-sm text-gray-400">{data.pista}{data.variante ? ` / ${data.variante}` : ''} · {data.largo.toLocaleString('es-AR')} m · {data.sectores.length ? `${data.sectores.length + 1} sectores` : 'sin sectores'}</p>
            <div className="space-y-2 border-t border-racing-border pt-3">
              <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wider text-gray-500">Sectores</p><button type="button" onClick={() => { setSectorNote(''); change({ sectores: data.sectores.length ? [] : [0.3333, 0.6667] }); }} className="text-sm text-gray-400 underline underline-offset-2 hover:text-white">{data.sectores.length ? 'No mostrar sectores' : 'Agregar sectores'}</button></div>
              {sectorNote && data.sectores.length ? <p className="text-sm text-yellow-200">{sectorNote}</p> : null}
              {data.sectores.map((cut, index) => <div key={index} className="flex items-center gap-3"><label htmlFor={`circuit-sector-${index}`} className="w-24 shrink-0 text-sm text-gray-300"><span className="mr-1.5 inline-block h-2.5 w-2.5" style={{ background: SECTOR_COLORS[index % SECTOR_COLORS.length] }}/>Fin del S{index + 1}</label><input id={`circuit-sector-${index}`} type="range" min="0" max="1" step="0.001" value={cut} onChange={event => moveSector(index, Number(event.target.value))} className="min-w-0 flex-1 accent-racing-red"/><span className="w-16 text-right text-sm tabular-nums text-white">{Math.round(cut * data.largo).toLocaleString('es-AR')} m</span></div>)}
            </div>
          </div>
          <div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Nombres de las curvas (opcional)</p><div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">{data.curvas.map((corner, index) => <label key={corner.n} className="flex items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center border border-racing-border font-racing font-bold text-white">{corner.n}</span><input type="text" maxLength={60} value={corner.name} placeholder={corner.dir === 'D' ? 'Derecha' : 'Izquierda'} aria-label={`Nombre de la curva ${corner.n}`} onChange={event => change({ curvas: data.curvas.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)) })} className="input-field min-w-0 flex-1 py-1.5 text-sm"/></label>)}</div></div>
        </div> : !busy ? <p className="border border-dashed border-racing-border px-4 py-10 text-center text-sm text-gray-500">Este circuito no tiene recorrido. Mientras tanto, la web muestra la imagen del trazado.</p> : null}
      </div>
      <footer className="flex items-center justify-between gap-3 border-t border-racing-border px-4 py-3">
        {stored ? <button type="button" disabled={Boolean(busy)} onClick={remove} className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-racing-red disabled:opacity-50"><TrashIcon className="h-4 w-4"/>Quitar recorrido</button> : <span/>}
        <button type="button" disabled={Boolean(busy) || !data || !dirty} onClick={save} className="btn-primary disabled:opacity-40">Guardar recorrido</button>
      </footer>
    </section>
  </div>, document.body);
}
