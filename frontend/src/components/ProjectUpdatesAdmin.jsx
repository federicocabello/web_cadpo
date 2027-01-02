import { useRef, useState } from 'react';
import { ArrowPathIcon, ChevronDownIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { projectsApi } from '../services/api';
import { formatProjectMonth } from '../utils/projectDates';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const FIRST_YEAR = 2020;
const iconButton = 'flex h-9 w-9 shrink-0 items-center justify-center border border-racing-border text-gray-300 hover:border-racing-red hover:text-white disabled:opacity-40';
const emptyForm = () => {
  const today = new Date();
  return { id: null, mes: today.getMonth() + 1, anio: today.getFullYear(), descripcion: '' };
};

// Actualizaciones de un proyecto: se cargan, corrigen y borran desde su tarjeta en Administración.
export default function ProjectUpdatesAdmin({ project, onChange, onDeletePhoto }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null); // null: formulario cerrado
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const fileInput = useRef(null);
  const updates = project.actualizaciones || [];
  const years = Array.from({ length: new Date().getFullYear() - FIRST_YEAR + 1 }, (_, index) => new Date().getFullYear() - index);
  const canSave = form && (form.descripcion.trim() || files.length || (form.id && project.fotos.some(photo => photo.idactualizacion === form.id)));

  const openForm = values => {
    setForm(values);
    setFiles([]);
    setMessage('');
    if (fileInput.current) fileInput.current.value = '';
  };

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const data = new FormData();
      data.append('mes', `${form.anio}-${String(form.mes).padStart(2, '0')}`);
      data.append('descripcion', form.descripcion.trim());
      files.forEach(file => data.append('fotos', file));
      const response = form.id ? await projectsApi.editUpdate(project.id, form.id, data) : await projectsApi.createUpdate(project.id, data);
      onChange(response.data.data);
      openForm(null);
      setMessage(response.data.message);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar la actualización.');
    } finally { setSaving(false); }
  };

  const remove = async update => {
    if (!window.confirm(`¿Eliminar la actualización de ${formatProjectMonth(update.fecha)} de ${project.titulo} con sus fotos?`)) return;
    try {
      const response = await projectsApi.removeUpdate(project.id, update.id);
      onChange(response.data.data);
      if (form?.id === update.id) openForm(null);
      setMessage(response.data.message);
    } catch (error) { setMessage(error.response?.data?.error || 'No se pudo eliminar la actualización.'); }
  };

  return (
    <div className="border-t border-racing-border bg-black/20">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-white/[0.03]">
        <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400"><ArrowPathIcon className="h-4 w-4 text-racing-red"/>Actualizaciones · {updates.length}</span>
        <ChevronDownIcon className={`h-4 w-4 text-gray-500 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}/>
      </button>
      {open ? (
        <div className="space-y-4 border-t border-racing-border p-4 sm:p-5">
          {form ? (
            <form onSubmit={save} className="space-y-4 border border-racing-red/40 bg-black/30 p-4">
              <h4 className="font-racing text-lg font-bold text-white">{form.id ? 'Modificar actualización' : 'Nueva actualización'}</h4>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="text-sm text-gray-300">Mes</span><select value={form.mes} onChange={event => setForm(current => ({ ...current, mes: Number(event.target.value) }))} className="input-field mt-2">{MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label>
                <label className="block"><span className="text-sm text-gray-300">Año</span><select value={form.anio} onChange={event => setForm(current => ({ ...current, anio: Number(event.target.value) }))} className="input-field mt-2">{years.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
              </div>
              <label className="block"><span className="text-sm text-gray-300">Descripción</span><textarea value={form.descripcion} onChange={event => setForm(current => ({ ...current, descripcion: event.target.value }))} className="input-field mt-2 min-h-28 resize-y" placeholder="Qué se avanzó en el proyecto..."/></label>
              <label className="block"><span className="text-sm text-gray-300">{form.id ? 'Sumar fotos' : 'Fotos'}</span><input ref={fileInput} type="file" multiple accept="image/avif,image/webp,image/jpeg,image/png" onChange={event => setFiles(Array.from(event.target.files || []).slice(0, 20))} className="input-field mt-2 file:mr-3 file:border-0 file:bg-racing-red file:px-3 file:py-2 file:font-semibold file:text-white"/><small className="mt-1 block text-gray-500">Hasta 20 fotos por carga, 8 MB cada una.</small></label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving || !canSave} className="min-h-11 bg-racing-red px-5 font-racing text-sm font-bold uppercase text-white hover:bg-racing-red-dark disabled:opacity-50">{saving ? 'Guardando...' : form.id ? 'Guardar cambios' : 'Publicar actualización'}</button>
                <button type="button" onClick={() => openForm(null)} disabled={saving} className="min-h-11 border border-racing-border px-4 font-racing text-xs font-bold uppercase text-gray-300 hover:border-white">Cancelar</button>
              </div>
            </form>
          ) : (
            <button type="button" onClick={() => openForm(emptyForm())} className="inline-flex min-h-11 items-center gap-2 bg-racing-red px-4 font-racing text-sm font-bold uppercase text-white hover:bg-racing-red-dark"><PlusIcon className="h-4 w-4"/>Agregar actualización</button>
          )}
          {message ? <p role="status" className="border border-racing-border bg-black/30 p-3 text-sm text-gray-300">{message}</p> : null}
          {updates.map(update => {
            const photos = project.fotos.filter(photo => photo.idactualizacion === update.id);
            return (
              <div key={update.id} className="border border-racing-border bg-black/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-racing text-base font-bold text-white">{formatProjectMonth(update.fecha)}</p>{update.descripcion ? <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-gray-400">{update.descripcion}</p> : null}</div>
                  <div className="flex gap-2">
                    <button type="button" disabled={saving} onClick={() => openForm({ id: update.id, mes: Number(update.fecha.slice(5, 7)), anio: Number(update.fecha.slice(0, 4)), descripcion: update.descripcion || '' })} className={iconButton} aria-label={`Editar la actualización de ${formatProjectMonth(update.fecha)}`}><PencilSquareIcon className="h-4 w-4"/></button>
                    <button type="button" disabled={saving} onClick={() => remove(update)} className={iconButton} aria-label={`Eliminar la actualización de ${formatProjectMonth(update.fecha)}`}><TrashIcon className="h-4 w-4"/></button>
                  </div>
                </div>
                {photos.length ? <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 2xl:grid-cols-6">{photos.map(photo => <div key={photo.id} className="relative aspect-video overflow-hidden bg-black"><img src={photo.imagen} alt="" loading="lazy" className="h-full w-full object-cover"/><button type="button" onClick={() => onDeletePhoto(project, photo)} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center bg-black/85 text-white hover:bg-racing-red" aria-label="Eliminar foto"><TrashIcon className="h-3.5 w-3.5"/></button></div>)}</div> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
