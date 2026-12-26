import { useEffect, useMemo, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PhotoIcon, PlusIcon, Squares2X2Icon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { registrationFormsApi } from '../services/api';

// Opciones elegibles del mod (trompas, llantas, etc.) dentro de un formulario de inscripción.
// Se renderiza dentro del <form> del formulario: todos los botones son type="button" y
// Enter en un campo no envía el formulario principal.

const emptyGroupForm = { id: '', titulo: '', descripcion: '', autos: [], habilitado: true };
const emptyItemForm = { id: '', titulo: '', descripcion: '', foto: null, fotoActual: '' };
let nextDraftKey = 1;
const newDraft = () => ({ key: nextDraftKey++, titulo: '', descripcion: '', foto: null });
const draftIsEmpty = draft => !draft.titulo.trim() && !draft.descripcion.trim() && !draft.foto;
const draftIsReady = draft => Boolean(draft.titulo.trim() && draft.foto);
const imageAccept = 'image/avif,image/webp,image/jpeg,image/png';

const blockEnter = event => {
  if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
};

function CarChips({ cars, selected, onToggle }) {
  const allCars = !selected.length;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" onClick={() => onToggle(null)} className={`border px-3 py-1.5 text-xs font-bold uppercase transition ${allCars ? 'border-cyan-300 bg-cyan-300/15 text-cyan-200' : 'border-racing-border text-gray-500 hover:text-white'}`}>Todos los autos</button>
      {cars.map(car => {
        const active = selected.includes(Number(car.id));
        return <button key={car.id} type="button" onClick={() => onToggle(Number(car.id))} className={`border px-3 py-1.5 text-xs font-bold uppercase transition ${active ? 'border-cyan-300 bg-cyan-300/15 text-cyan-200' : 'border-racing-border text-gray-500 hover:text-white'}`}>{car.marca} {car.modelo}</button>;
      })}
    </div>
  );
}

// Recuadro para elegir la imagen de una opción, con vista previa.
function ImagePicker({ file, currentUrl = '', onChange }) {
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const image = preview || currentUrl;
  return (
    <label className={`group relative flex aspect-video w-full cursor-pointer items-center justify-center overflow-hidden border bg-black/40 transition-colors focus-within:border-cyan-300 hover:border-cyan-300 ${image ? 'border-racing-border' : 'border-dashed border-cyan-300/50'}`}>
      <input type="file" accept={imageAccept} aria-label="Imagen de la opción" onChange={event => { const [chosen] = event.target.files || []; if (chosen) onChange(chosen); event.target.value = ''; }} className="sr-only"/>
      {image ? <>
        <img src={image} alt="" className="h-full w-full object-cover"/>
        <span className="absolute inset-x-0 bottom-0 bg-black/75 py-1 text-center text-[10px] font-bold uppercase tracking-wider text-white">Cambiar imagen</span>
      </> : <span className="flex flex-col items-center gap-1 text-xs font-bold uppercase tracking-wider text-cyan-200"><PhotoIcon className="h-7 w-7"/>Elegir imagen</span>}
    </label>
  );
}

function RegistrationOptionsAdmin({ championshipId, cars }) {
  const [groups, setGroups] = useState([]);
  const [groupForm, setGroupForm] = useState(emptyGroupForm);
  const [itemForms, setItemForms] = useState({});
  const [drafts, setDrafts] = useState(() => [newDraft()]);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setGroups([]); setGroupForm(emptyGroupForm); setItemForms({}); setDrafts([newDraft()]); setMessage('');
    if (!championshipId) return;
    registrationFormsApi.getOptions(championshipId)
      .then(response => setGroups(response.data.data || []))
      .catch(error => setMessage(error.response?.data?.error || 'No se pudieron cargar las opciones del mod.'));
  }, [championshipId]);

  const carNames = useMemo(() => new Map(cars.map(car => [Number(car.id), `${car.marca} ${car.modelo}`])), [cars]);

  const run = async (request, onSuccess) => {
    setSaving(true); setMessage('');
    try {
      const response = await request();
      setGroups(response.data.data || []);
      setMessage(response.data.message || '');
      onSuccess?.();
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar el cambio.');
    } finally { setSaving(false); }
  };

  const toggleGroupCar = carId => setGroupForm(current => ({
    ...current,
    autos: carId === null ? [] : current.autos.includes(carId) ? current.autos.filter(id => id !== carId) : [...current.autos, carId],
  }));

  const updateDraft = (key, changes) => setDrafts(current => current.map(draft => (draft.key === key ? { ...draft, ...changes } : draft)));
  const resetGroupForm = () => { setGroupForm(emptyGroupForm); setDrafts([newDraft()]); };
  const filledDrafts = drafts.filter(draft => !draftIsEmpty(draft));
  const incompleteDrafts = filledDrafts.some(draft => !draftIsReady(draft));

  // Guarda el grupo y sube sus opciones una por una. Si alguna falla, las que faltan
  // quedan en pantalla con el grupo ya creado, para reintentar sin duplicar nada.
  const saveGroup = async () => {
    const payload = { titulo: groupForm.titulo, descripcion: groupForm.descripcion, autos: groupForm.autos, habilitado: groupForm.habilitado };
    setSaving(true); setMessage('');
    let groupSaved = false;
    try {
      let groupId = groupForm.id;
      let response;
      if (groupId) {
        response = await registrationFormsApi.updateOptionGroup(championshipId, groupId, payload);
      } else {
        const previousIds = new Set(groups.map(group => String(group.id)));
        response = await registrationFormsApi.createOptionGroup(championshipId, payload);
        groupId = (response.data.data || []).find(group => !previousIds.has(String(group.id)))?.id;
      }
      setGroups(response.data.data || []);
      groupSaved = true;
      if (groupId) setGroupForm(current => ({ ...current, id: groupId }));
      if (!groupId && filledDrafts.length) throw new Error('Grupo sin id');
      for (const draft of filledDrafts) {
        const data = new FormData();
        data.append('titulo', draft.titulo);
        data.append('descripcion', draft.descripcion);
        data.append('foto', draft.foto);
        const itemResponse = await registrationFormsApi.createOptionItem(championshipId, groupId, data);
        setGroups(itemResponse.data.data || []);
        setDrafts(current => current.filter(item => item.key !== draft.key));
      }
      setMessage(filledDrafts.length
        ? `Grupo "${payload.titulo.trim()}" guardado con ${filledDrafts.length} opci${filledDrafts.length === 1 ? 'ón nueva' : 'ones nuevas'}.`
        : response.data.message || '');
      resetGroupForm();
    } catch (error) {
      const detail = error.response?.data?.error || 'No se pudo guardar el cambio.';
      setMessage(groupSaved ? `El grupo se guardó, pero faltan subir las opciones que quedaron cargadas: ${detail}` : detail);
    } finally { setSaving(false); }
  };

  const toggleGroupEnabled = group => run(() => registrationFormsApi.updateOptionGroup(championshipId, group.id, {
    titulo: group.titulo, descripcion: group.descripcion, autos: group.autos, habilitado: !group.habilitado,
  }));

  const deleteGroup = group => {
    if (!window.confirm(`¿Eliminar el grupo "${group.titulo}" con todas sus opciones?`)) return;
    run(() => registrationFormsApi.removeOptionGroup(championshipId, group.id), () => {
      if (String(groupForm.id) === String(group.id)) resetGroupForm();
    });
  };

  const itemForm = groupId => itemForms[groupId] || emptyItemForm;
  const updateItemForm = (groupId, changes) => setItemForms(current => ({ ...current, [groupId]: { ...(current[groupId] || emptyItemForm), ...changes } }));
  const resetItemForm = groupId => setItemForms(current => ({ ...current, [groupId]: emptyItemForm }));

  const saveItem = groupId => {
    const form = itemForm(groupId);
    const data = new FormData();
    data.append('titulo', form.titulo);
    data.append('descripcion', form.descripcion);
    if (form.foto) data.append('foto', form.foto);
    run(
      () => form.id
        ? registrationFormsApi.updateOptionItem(championshipId, groupId, form.id, data)
        : registrationFormsApi.createOptionItem(championshipId, groupId, data),
      () => resetItemForm(groupId),
    );
  };

  const deleteItem = (groupId, item) => {
    if (!window.confirm(`¿Eliminar la opción "${item.titulo}"?`)) return;
    run(() => registrationFormsApi.removeOptionItem(championshipId, groupId, item.id), () => {
      if (String(itemForm(groupId).id) === String(item.id)) resetItemForm(groupId);
    });
  };

  return (
    <section className="border border-cyan-300/30 bg-cyan-300/[0.04] p-4 sm:p-5" onKeyDown={blockEnter}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-racing text-xl font-bold text-white"><Squares2X2Icon className="h-6 w-6 text-cyan-300"/>Opciones del mod</p>
          <p className="mt-1 max-w-3xl text-xs text-gray-500">Si el mod permite elegir partes del auto, creá un grupo por cada una (por ejemplo Trompa o Llantas) y cargale las opciones, cada una con su imagen: el piloto elige tocando la imagen. Cada piloto va a tener que elegir obligatoriamente una opción de cada grupo que aplique a su auto. Si el mod no tiene opciones, dejá esta sección vacía.</p>
        </div>
        <span className="border border-cyan-300/40 px-3 py-1 text-xs font-bold uppercase text-cyan-200">{groups.length} grupo{groups.length === 1 ? '' : 's'}</span>
      </div>

      <div className="mt-5 border border-racing-border bg-black/25 p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">{groupForm.id ? 'Modificar grupo' : 'Nuevo grupo'}</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label><span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Título</span><input value={groupForm.titulo} onChange={event => setGroupForm(current => ({ ...current, titulo: event.target.value }))} className="input-field mt-2" placeholder="Ej.: Trompa"/></label>
          <label><span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Descripción <span className="normal-case text-gray-600">(opcional)</span></span><input value={groupForm.descripcion} onChange={event => setGroupForm(current => ({ ...current, descripcion: event.target.value }))} className="input-field mt-2" placeholder="Ej.: Elegí el frente que va a usar tu auto"/></label>
          <div className="md:col-span-2"><span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Autos en los que aparece</span><CarChips cars={cars} selected={groupForm.autos} onToggle={toggleGroupCar}/></div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wider"><input type="checkbox" checked={groupForm.habilitado} onChange={event => setGroupForm(current => ({ ...current, habilitado: event.target.checked }))} className="h-4 w-4 accent-green-500"/><span className={groupForm.habilitado ? 'text-green-400' : 'text-gray-500'}>{groupForm.habilitado ? 'Habilitado' : 'Deshabilitado'}</span></label>
        </div>
        <div className="mt-5 border-t border-racing-border pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{groupForm.id ? 'Agregar opciones a este grupo' : 'Opciones para elegir'}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {drafts.map((draft, index) => (
              <div key={draft.key} className="relative border border-racing-border bg-racing-dark p-3">
                <ImagePicker file={draft.foto} onChange={foto => updateDraft(draft.key, { foto })}/>
                <input value={draft.titulo} onChange={event => updateDraft(draft.key, { titulo: event.target.value })} className="input-field mt-3" placeholder={`Título de la opción ${index + 1}`} aria-label={`Título de la opción ${index + 1}`}/>
                <input value={draft.descripcion} onChange={event => updateDraft(draft.key, { descripcion: event.target.value })} className="input-field mt-2 text-sm" placeholder="Descripción (opcional)" aria-label={`Descripción de la opción ${index + 1}`}/>
                {drafts.length > 1 || !draftIsEmpty(draft) ? <button type="button" onClick={() => setDrafts(current => { const rest = current.filter(item => item.key !== draft.key); return rest.length ? rest : [newDraft()]; })} disabled={saving} className="absolute right-1 top-1 inline-flex h-8 w-8 items-center justify-center bg-black/80 text-gray-300 hover:text-racing-red" aria-label={`Quitar la opción ${index + 1}`}><XMarkIcon className="h-4 w-4"/></button> : null}
              </div>
            ))}
            <button type="button" onClick={() => setDrafts(current => [...current, newDraft()])} disabled={saving} className="flex min-h-[7rem] flex-col items-center justify-center gap-2 border border-dashed border-racing-border text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:border-cyan-300 hover:text-cyan-200"><PlusIcon className="h-6 w-6"/>Otra opción</button>
          </div>
          {incompleteDrafts ? <p className="mt-3 text-xs text-yellow-200">Cada opción necesita título e imagen.</p> : null}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          {groupForm.id ? <button type="button" onClick={resetGroupForm} className="border border-racing-border px-4 py-3 text-xs font-bold uppercase text-gray-400 hover:text-white">Cancelar edición</button> : null}
          <button type="button" onClick={saveGroup} disabled={saving || !groupForm.titulo.trim() || incompleteDrafts} className="inline-flex items-center justify-center gap-2 bg-cyan-300 px-5 py-3 text-xs font-bold uppercase text-black transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"><PlusIcon className="h-4 w-4"/>{saving ? 'Guardando...' : groupForm.id ? 'Guardar grupo' : 'Crear grupo'}</button>
        </div>
      </div>

      {message ? <p className="mt-4 text-sm text-cyan-100">{message}</p> : null}

      <div className="mt-5 space-y-4">
        {groups.map((group, index) => {
          const form = itemForm(group.id);
          return (
            <article key={group.id} className={`border bg-racing-dark ${group.habilitado ? 'border-racing-border' : 'border-dashed border-gray-700 opacity-75'}`}>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-racing-border px-4 py-3">
                <div className="min-w-0">
                  <p className="font-racing text-lg font-bold uppercase text-white">{index + 1}. {group.titulo} <span className="ml-2 text-xs font-semibold normal-case text-gray-500">{group.opciones.length} opci{group.opciones.length === 1 ? 'ón' : 'ones'}</span></p>
                  {group.descripcion ? <p className="mt-0.5 text-xs text-gray-400">{group.descripcion}</p> : null}
                  <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-200/80">{group.autos.length ? group.autos.map(id => carNames.get(id) || `Auto ${id}`).join(' · ') : 'Todos los autos'}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => toggleGroupEnabled(group)} disabled={saving} className={`mr-2 px-2.5 py-1.5 text-[11px] font-bold uppercase ${group.habilitado ? 'bg-green-500/15 text-green-400' : 'bg-gray-500/15 text-gray-400'}`}>{group.habilitado ? 'Habilitado' : 'Deshabilitado'}</button>
                  <button type="button" onClick={() => run(() => registrationFormsApi.moveOptionGroup(championshipId, group.id, 'arriba'))} disabled={saving || index === 0} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-400 hover:text-white disabled:opacity-30" aria-label={`Subir ${group.titulo}`}><ArrowUpIcon className="h-4 w-4"/></button>
                  <button type="button" onClick={() => run(() => registrationFormsApi.moveOptionGroup(championshipId, group.id, 'abajo'))} disabled={saving || index === groups.length - 1} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-400 hover:text-white disabled:opacity-30" aria-label={`Bajar ${group.titulo}`}><ArrowDownIcon className="h-4 w-4"/></button>
                  <button type="button" onClick={() => { setDrafts([newDraft()]); setGroupForm({ id: group.id, titulo: group.titulo, descripcion: group.descripcion, autos: group.autos, habilitado: group.habilitado }); }} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-400 hover:border-cyan-300 hover:text-cyan-300" aria-label={`Modificar ${group.titulo}`}><PencilSquareIcon className="h-4 w-4"/></button>
                  <button type="button" onClick={() => deleteGroup(group)} disabled={saving} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-500 hover:border-racing-red hover:text-racing-red" aria-label={`Eliminar ${group.titulo}`}><TrashIcon className="h-4 w-4"/></button>
                </div>
              </header>

              <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {group.opciones.map(item => (
                  <div key={item.id} className="overflow-hidden border border-racing-border bg-black/30">
                    <div className="relative aspect-video bg-black"><img src={item.foto} alt={item.titulo} className="h-full w-full object-cover"/>{item.elegidas ? <span className="absolute right-2 top-2 bg-cyan-300 px-2 py-0.5 text-[10px] font-bold uppercase text-black">{item.elegidas} piloto{item.elegidas === 1 ? '' : 's'}</span> : null}</div>
                    <div className="p-3">
                      <p className="font-bold text-white">{item.titulo}</p>
                      {item.descripcion ? <p className="mt-1 text-xs text-gray-400">{item.descripcion}</p> : null}
                      <div className="mt-3 flex gap-2">
                        <button type="button" onClick={() => updateItemForm(group.id, { id: item.id, titulo: item.titulo, descripcion: item.descripcion, foto: null, fotoActual: item.foto })} className="flex-1 border border-racing-border px-3 py-1.5 text-xs font-bold uppercase text-gray-300 hover:border-cyan-300 hover:text-cyan-300">Modificar</button>
                        <button type="button" onClick={() => deleteItem(group.id, item)} disabled={saving} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-500 hover:border-racing-red hover:text-racing-red" aria-label={`Eliminar ${item.titulo}`}><TrashIcon className="h-4 w-4"/></button>
                      </div>
                    </div>
                  </div>
                ))}
                {!group.opciones.length ? <p className="flex items-center gap-2 border border-dashed border-yellow-400/40 px-3 py-6 text-sm text-yellow-200 sm:col-span-2 xl:col-span-4"><PhotoIcon className="h-5 w-5 shrink-0"/>Este grupo todavía no tiene opciones, así que no aparece en el formulario. Cargale al menos una.</p> : null}
              </div>

              <div className="border-t border-racing-border bg-black/20 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">{form.id ? 'Modificar opción' : `Agregar opción a ${group.titulo}`}</p>
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-[11rem_1fr_1.4fr_auto] xl:items-end">
                  <div className="max-w-[16rem] md:col-span-2 xl:col-span-1"><ImagePicker file={form.foto} currentUrl={form.fotoActual} onChange={foto => updateItemForm(group.id, { foto })}/></div>
                  <label><span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Título</span><input value={form.titulo} onChange={event => updateItemForm(group.id, { titulo: event.target.value })} className="input-field mt-1.5" placeholder="Ej.: Trompa 2024"/></label>
                  <label><span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Descripción <span className="normal-case text-gray-600">(opcional)</span></span><input value={form.descripcion} onChange={event => updateItemForm(group.id, { descripcion: event.target.value })} className="input-field mt-1.5" placeholder="Ej.: Frente con toma de aire baja"/></label>
                  <div className="flex gap-2 md:col-span-2 md:justify-end xl:col-span-1">
                    {form.id ? <button type="button" onClick={() => resetItemForm(group.id)} className="border border-racing-border px-3 py-3 text-xs font-bold uppercase text-gray-400 hover:text-white">Cancelar</button> : null}
                    <button type="button" onClick={() => saveItem(group.id)} disabled={saving || !form.titulo.trim() || (!form.id && !form.foto)} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap bg-cyan-300 px-4 py-3 text-xs font-bold uppercase text-black transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40">{form.id ? 'Guardar' : <><PlusIcon className="h-4 w-4"/>Agregar</>}</button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {!groups.length ? <p className="border border-dashed border-racing-border py-8 text-center text-sm text-gray-500">Este formulario no tiene opciones del mod. Los pilotos solo eligen el auto.</p> : null}
      </div>
    </section>
  );
}

export default RegistrationOptionsAdmin;
