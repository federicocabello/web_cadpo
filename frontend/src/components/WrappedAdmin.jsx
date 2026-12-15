import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, MusicalNoteIcon, PhotoIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { siteApi } from '../services/api';
import SiteToggle from './SiteToggle';

const currentYear = new Date().getFullYear();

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
        if (loaded.length) setSelectedYear(loaded[0].anio);
      })
      .catch(error => setMessage(error.response?.data?.error || 'No se pudo cargar Wrapped.'))
      .finally(() => setLoading(false));
  }, []);

  const yearList = useMemo(() => [...new Set([currentYear, ...extraYears, ...years.map(year => year.anio)])].sort((a, b) => b - a), [extraYears, years]);
  const current = years.find(year => year.anio === selectedYear) || { anio: selectedYear, cancion: null, cancion_nombre: '', imagenes: [] };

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

      <section className="card-glass p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-racing text-2xl font-bold uppercase">Wrapped por año</h2>
            <p className="mt-1 text-sm text-gray-400">Las imágenes van en 1920 x 1080 y pasan en este orden, con la canción del año de fondo.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-300">Año
              <select value={selectedYear} onChange={event => setSelectedYear(Number(event.target.value))} className="input-field mt-2 w-32">
                {yearList.map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className="text-sm text-gray-300">Otro año
              <input type="number" min="2000" max="2100" value={newYear} onChange={event => setNewYear(event.target.value)} className="input-field mt-2 w-28" placeholder="2025" />
            </label>
            <button type="button" onClick={addYear} className="btn-secondary px-4 py-3"><PlusIcon className="h-4 w-4" />Sumar</button>
          </div>
        </div>
        {message ? <p className="mt-4 text-sm text-gray-200" role="status">{message}</p> : null}
        {busy ? <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Subiendo"><div className="h-full bg-racing-red transition-[width] duration-200" style={{ width: `${progress}%` }} /></div> : null}
      </section>

      {loading ? <p className="text-sm text-gray-400">Cargando…</p> : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <section className="card-glass space-y-4 p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase"><MusicalNoteIcon className="h-5 w-5 text-fuchsia-300" />Canción {selectedYear}</h3>
            {current.cancion ? (
              <>
                <p className="truncate text-sm text-gray-200" title={current.cancion_nombre}>{current.cancion_nombre}</p>
                <audio src={current.cancion} controls preload="none" className="w-full" />
                <button type="button" disabled={Boolean(busy)} onClick={() => window.confirm('¿Quitar la canción de este año?') && run('quitar', () => siteApi.removeWrappedSong(selectedYear), 'Canción quitada.')} className="inline-flex items-center gap-2 text-sm text-red-300 hover:text-red-200 disabled:opacity-50"><TrashIcon className="h-4 w-4" />Quitar canción</button>
              </>
            ) : <p className="text-sm text-gray-400">Todavía no tiene canción.</p>}
            <label className={`btn-secondary cursor-pointer px-4 py-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              <MusicalNoteIcon className="h-4 w-4" />{current.cancion ? 'Reemplazar canción' : 'Subir canción'}
              <input type="file" accept=".mp3,audio/mpeg" className="sr-only" disabled={Boolean(busy)} onChange={event => { uploadSong(event.target.files?.[0]); event.target.value = ''; }} />
            </label>
            <p className="text-xs text-gray-500">MP3, hasta 30 MB. Suena en loop mientras pasan las imágenes de este año.</p>
          </section>

          <section className="card-glass space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase"><PhotoIcon className="h-5 w-5 text-cyan-300" />Imágenes {selectedYear} ({current.imagenes.length})</h3>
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
                    <div className="relative aspect-[4/5] bg-black">
                      <img src={image.imagen} alt={`Imagen ${index + 1} de ${selectedYear}`} className="h-full w-full object-cover" loading="lazy" />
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
            ) : <p className="border border-dashed border-white/15 p-8 text-center text-sm text-gray-400">Este año todavía no tiene imágenes. Sin imágenes no aparece en la página.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
