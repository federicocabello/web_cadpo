import { useEffect, useMemo, useState } from 'react';
import { ArchiveBoxIcon, ArrowLeftIcon, ArrowRightIcon, LockClosedIcon, LockOpenIcon, MusicalNoteIcon, PhotoIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { siteApi } from '../services/api';
import SiteToggle from './SiteToggle';
import WrappedBannerAdmin from './WrappedBannerAdmin';

const currentYear = new Date().getFullYear();
// El Wrapped histórico (todas las temporadas juntas) se guarda como año 0.
const HISTORIC = 0;
const yearLabel = year => (year === HISTORIC ? 'Histórico' : year);

// Convierte la fecha guardada (UTC) al formato del campo de fecha y hora, en la hora de esta compu.
const toLocalInput = iso => {
  if (!iso) return '';
  const date = new Date(iso);
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const formatRelease = iso => {
  const date = new Date(iso);
  return `${date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })} a las ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} hs`;
};

// Fecha de estreno del año: hasta ese momento se ve bloqueado en la web, con cuenta regresiva.
function ReleaseEditor({ year, busy, onSave }) {
  const [value, setValue] = useState(toLocalInput(year.estreno));
  useEffect(() => { setValue(toLocalInput(year.estreno)); }, [year.anio, year.estreno]);
  const locked = Boolean(year.estreno) && new Date(year.estreno).getTime() > Date.now();
  return (
    <section className="card-glass flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase">
          {locked ? <LockClosedIcon className="h-5 w-5 text-amber-300" /> : <LockOpenIcon className="h-5 w-5 text-emerald-400" />}{year.anio === HISTORIC ? 'Estreno del histórico' : `Estreno ${year.anio}`}
        </h3>
        <p className="mt-1 text-sm text-gray-400">
          {year.estreno
            ? locked ? `Bloqueado con cuenta regresiva hasta el ${formatRelease(year.estreno)}. Las imágenes y la canción no se muestran hasta ese momento.` : `Estrenado el ${formatRelease(year.estreno)}.`
            : year.anio === HISTORIC
              ? 'Sin fecha: no aparece en la página hasta que tenga imágenes. Poné una fecha estimada para mostrarlo bloqueado con la cuenta regresiva; la podés cambiar cuando quieras.'
              : 'Sin fecha de estreno: el año se ve apenas tiene imágenes.'}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm text-gray-300">{year.anio === HISTORIC ? 'Fecha estimada de estreno' : 'Fecha y hora de estreno'}
          <input type="datetime-local" value={value} onChange={event => setValue(event.target.value)} className="input-field mt-2 w-60" />
        </label>
        <button type="button" disabled={busy || !value} onClick={() => onSave(new Date(value).toISOString())} className="btn-primary px-4 py-3 disabled:opacity-50">Guardar</button>
        {year.estreno ? <button type="button" disabled={busy} onClick={() => window.confirm('¿Quitar la fecha de estreno? El año se va a ver apenas tenga imágenes.') && onSave(null)} className="btn-secondary px-4 py-3 disabled:opacity-50">Quitar fecha</button> : null}
      </div>
    </section>
  );
}

// Wrapped: imágenes por año (en el orden del carrusel) y una canción de fondo para cada año.
export default function WrappedAdmin() {
  const [years, setYears] = useState([]);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [newYear, setNewYear] = useState('');
  const [extraYears, setExtraYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    siteApi.getWrappedAdmin()
      .then(response => {
        const loaded = response.data.data?.anios || [];
        setYears(loaded);
        const firstYear = loaded.find(year => year.anio !== HISTORIC);
        if (firstYear) setSelectedYear(firstYear.anio);
      })
      .catch(error => setMessage(error.response?.data?.error || 'No se pudo cargar Wrapped.'))
      .finally(() => setLoading(false));
  }, []);

  const yearList = useMemo(() => [...new Set([currentYear, ...extraYears, ...years.map(year => year.anio)])].filter(year => year !== HISTORIC).sort((a, b) => b - a), [extraYears, years]);
  const isHistoric = selectedYear === HISTORIC;
  const historic = years.find(year => year.anio === HISTORIC);
  const label = yearLabel(selectedYear);
  const current = years.find(year => year.anio === selectedYear) || { anio: selectedYear, cancion: null, cancion_nombre: '', estreno: null, imagenes: [] };

  const run = async (label, action, success) => {
    setBusy(label);
    setProgress(0);
    setMessage('');
    try {
      const response = await action();
      setYears(response.data.data || []);
      if (success) setMessage(success);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo completar la acción.');
    } finally {
      setBusy('');
      setProgress(0);
    }
  };
  const onProgress = event => { if (event.total) setProgress(Math.round((event.loaded / event.total) * 100)); };

  const addYear = () => {
    const year = Number(newYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) { setMessage('Escribí un año válido.'); return; }
    setExtraYears(list => [...new Set([...list, year])]);
    setSelectedYear(year);
    setNewYear('');
  };

  const uploadImages = files => {
    const list = [...(files || [])];
    if (!list.length) return;
    const data = new FormData();
    list.forEach(file => data.append('imagenes', file));
    run('imagenes', () => siteApi.addWrappedImages(selectedYear, data, onProgress), `${list.length} imagen${list.length === 1 ? '' : 'es'} agregada${list.length === 1 ? '' : 's'}.`);
  };
  const uploadSong = file => {
    if (!file) return;
    const data = new FormData();
    data.append('cancion', file);
    run('cancion', () => siteApi.setWrappedSong(selectedYear, data, onProgress), 'Canción guardada.');
  };

  return (
    <div className="space-y-6">
      <SiteToggle settingKey="wrapped" title="Botón Wrapped en el menú" description="Mientras esté habilitado aparece arriba, resaltado y con animación, y la página muestra los años que tienen imágenes." />

      <WrappedBannerAdmin type="anual" title="Placa del Wrapped del año" />
      <WrappedBannerAdmin type="historico" title="Placa del Wrapped histórico" estreno={historic?.estreno} />

      <section className="card-glass p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-racing text-2xl font-bold uppercase">Wrapped por año</h2>
            <p className="mt-1 text-sm text-gray-400">Las imágenes van en 1920 x 1080 y pasan en este orden, con la canción del año de fondo.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-300">Año
              <select value={isHistoric ? '' : selectedYear} onChange={event => setSelectedYear(Number(event.target.value))} className="input-field mt-2 w-32">
                {isHistoric ? <option value="" disabled>—</option> : null}
                {yearList.map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className="text-sm text-gray-300">Otro año
              <input type="number" min="2000" max="2100" value={newYear} onChange={event => setNewYear(event.target.value)} className="input-field mt-2 w-28" placeholder="2025" />
            </label>
            <button type="button" onClick={addYear} className="btn-secondary px-4 py-3"><PlusIcon className="h-4 w-4" />Sumar</button>
          </div>
        </div>
        {/* Acceso aparte al Wrapped histórico, con su propio estilo de archivo */}
        <button
          type="button"
          onClick={() => setSelectedYear(HISTORIC)}
          aria-pressed={isHistoric}
          className={`mt-5 flex w-full items-center gap-4 border-2 px-4 py-3 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.99] ${isHistoric ? 'border-[#D3121B] bg-[#ECE4D4] text-[#151312]' : 'border-[#ECE4D4]/30 bg-[#ECE4D4]/[0.06] text-[#ECE4D4] hover:border-[#ECE4D4]/60'}`}
        >
          <ArchiveBoxIcon className={`h-8 w-8 shrink-0 ${isHistoric ? 'text-[#D3121B]' : ''}`} />
          <span className="min-w-0 flex-1">
            <span className="block font-racing text-lg font-bold uppercase tracking-[0.18em]">Wrapped histórico</span>
            <span className={`block text-xs ${isHistoric ? 'text-[#6E665B]' : 'text-gray-400'}`}>Todas las temporadas juntas. Tiene su propia fecha estimada de estreno y aparece destacado en la página.</span>
          </span>
          <span className={`shrink-0 border px-2 py-1 font-racing text-xs font-bold uppercase tracking-wider ${isHistoric ? 'border-[#D3121B] text-[#D3121B]' : 'border-white/20 text-gray-300'}`}>
            {historic?.estreno && new Date(historic.estreno).getTime() > Date.now() ? 'Con cuenta regresiva' : historic?.imagenes?.length ? `${historic.imagenes.length} imágenes` : 'Sin cargar'}
          </span>
        </button>
        {message ? <p className="mt-4 text-sm text-gray-200" role="status">{message}</p> : null}
        {busy ? <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Subiendo"><div className="h-full bg-racing-red transition-[width] duration-200" style={{ width: `${progress}%` }} /></div> : null}
      </section>

      {loading ? null : <ReleaseEditor year={current} busy={Boolean(busy)} onSave={estreno => run('estreno', () => siteApi.setWrappedRelease(selectedYear, estreno), estreno ? 'Fecha de estreno guardada.' : 'Fecha de estreno quitada.')} />}

      {loading ? <p className="text-sm text-gray-400">Cargando…</p> : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <section className="card-glass space-y-4 p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase"><MusicalNoteIcon className="h-5 w-5 text-fuchsia-300" />Canción {label}</h3>
            {current.cancion ? (
              <>
                <p className="truncate text-sm text-gray-200" title={current.cancion_nombre}>{current.cancion_nombre}</p>
                <audio src={current.cancion} controls preload="none" className="w-full" />
                <button type="button" disabled={Boolean(busy)} onClick={() => window.confirm(isHistoric ? '¿Quitar la canción del histórico?' : '¿Quitar la canción de este año?') && run('quitar', () => siteApi.removeWrappedSong(selectedYear), 'Canción quitada.')} className="inline-flex items-center gap-2 text-sm text-red-300 hover:text-red-200 disabled:opacity-50"><TrashIcon className="h-4 w-4" />Quitar canción</button>
              </>
            ) : <p className="text-sm text-gray-400">Todavía no tiene canción.</p>}
            <label className={`btn-secondary cursor-pointer px-4 py-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              <MusicalNoteIcon className="h-4 w-4" />{current.cancion ? 'Reemplazar canción' : 'Subir canción'}
              <input type="file" accept=".mp3,audio/mpeg" className="sr-only" disabled={Boolean(busy)} onChange={event => { uploadSong(event.target.files?.[0]); event.target.value = ''; }} />
            </label>
            <p className="text-xs text-gray-500">MP3, hasta 30 MB. Suena en loop mientras pasan las imágenes.</p>
          </section>

          <section className="card-glass space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase"><PhotoIcon className="h-5 w-5 text-cyan-300" />Imágenes {label} ({current.imagenes.length})</h3>
              <label className={`btn-primary cursor-pointer px-4 py-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
                <PlusIcon className="h-4 w-4" />Agregar imágenes
                <input type="file" multiple accept=".avif,.webp,.jpg,.jpeg,.png,.gif,image/*" className="sr-only" disabled={Boolean(busy)} onChange={event => { uploadImages(event.target.files); event.target.value = ''; }} />
              </label>
            </div>
            <p className="text-xs text-gray-500">Hasta 40 por vez, de 15 MB cada una. Se suman al final del carrusel.</p>
            {current.imagenes.length ? (
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
                {current.imagenes.map((image, index) => (
                  <li key={image.id} className="overflow-hidden border border-racing-border bg-black/40">
                    <div className="relative aspect-video bg-black">
                      <img src={image.imagen} alt={`Imagen ${index + 1} de ${label}`} className="h-full w-full object-cover" loading="lazy" />
                      <span className="absolute left-1.5 top-1.5 bg-black/75 px-1.5 py-0.5 text-[11px] font-bold text-white">{index + 1}</span>
                    </div>
                    <div className="flex items-center justify-between gap-1 p-1.5">
                      <span className="flex gap-1">
                        <button type="button" disabled={Boolean(busy) || index === 0} onClick={() => run('mover', () => siteApi.moveWrappedImage(image.id, 'arriba'))} className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-gray-300 hover:text-white disabled:opacity-30" aria-label="Mover antes" title="Mover antes"><ArrowLeftIcon className="h-4 w-4" /></button>
                        <button type="button" disabled={Boolean(busy) || index === current.imagenes.length - 1} onClick={() => run('mover', () => siteApi.moveWrappedImage(image.id, 'abajo'))} className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-gray-300 hover:text-white disabled:opacity-30" aria-label="Mover después" title="Mover después"><ArrowRightIcon className="h-4 w-4" /></button>
                      </span>
                      <button type="button" disabled={Boolean(busy)} onClick={() => window.confirm('¿Eliminar esta imagen?') && run('borrar', () => siteApi.removeWrappedImage(image.id), 'Imagen eliminada.')} className="inline-flex h-8 w-8 items-center justify-center border border-white/10 text-gray-400 hover:border-red-400/60 hover:text-red-300 disabled:opacity-30" aria-label="Eliminar imagen" title="Eliminar"><TrashIcon className="h-4 w-4" /></button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="border border-dashed border-white/15 p-8 text-center text-sm text-gray-400">{isHistoric ? 'El histórico todavía no tiene imágenes. Con una fecha estimada se muestra bloqueado; sin fecha ni imágenes no aparece.' : 'Este año todavía no tiene imágenes. Sin imágenes no aparece en la página.'}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
