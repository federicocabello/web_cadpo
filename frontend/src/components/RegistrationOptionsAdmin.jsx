import { useEffect, useMemo, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PhotoIcon, PlusIcon, Squares2X2Icon, TrashIcon } from '@heroicons/react/24/outline';
import { registrationFormsApi } from '../services/api';

// Opciones elegibles del mod (trompas, llantas, etc.) dentro de un formulario de inscripción.
// Se renderiza dentro del <form> del formulario: todos los botones son type="button" y
// Enter en un campo no envía el formulario principal.

const emptyGroupForm = { id: '', titulo: '', descripcion: '', autos: [], habilitado: true };
const emptyItemForm = { id: '', titulo: '', descripcion: '', foto: null };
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

function RegistrationOptionsAdmin({ championshipId, cars }) {
  const [groups, setGroups] = useState([]);
  const [groupForm, setGroupForm] = useState(emptyGroupForm);
  const [itemForms, setItemForms] = useState({});
  const [fileInputKeys, setFileInputKeys] = useState({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setGroups([]); setGroupForm(emptyGroupForm); setItemForms({}); setMessage('');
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

  const saveGroup = () => {
    const payload = { titulo: groupForm.titulo, descripcion: groupForm.descripcion, autos: groupForm.autos, habilitado: groupForm.habilitado };
    run(
      () => groupForm.id
        ? registrationFormsApi.updateOptionGroup(championshipId, groupForm.id, payload)
        : registrationFormsApi.createOptionGroup(championshipId, payload),
      () => setGroupForm(emptyGroupForm),
    );
  };

  const toggleGroupEnabled = group => run(() => registrationFormsApi.updateOptionGroup(championshipId, group.id, {
    titulo: group.titulo, descripcion: group.descripcion, autos: group.autos, habilitado: !group.habilitado,
  }));

  const deleteGroup = group => {
    if (!window.confirm(`¿Eliminar el grupo "${group.titulo}" con todas sus opciones?`)) return;
    run(() => registrationFormsApi.removeOptionGroup(championshipId, group.id), () => {
      if (String(groupForm.id) === String(group.id)) setGroupForm(emptyGroupForm);
    });
  };

  const itemForm = groupId => itemForms[groupId] || emptyItemForm;
  const updateItemForm = (groupId, changes) => setItemForms(current => ({ ...current, [groupId]: { ...(current[groupId] || emptyItemForm), ...changes } }));
  const resetItemForm = groupId => {
    setItemForms(current => ({ ...current, [groupId]: emptyItemForm }));
    setFileInputKeys(current => ({ ...current, [groupId]: (current[groupId] || 0) + 1 }));
  };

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
          <p className="mt-1 max-w-3xl text-xs text-gray-500">Si el mod permite elegir partes del auto, creá un grupo por cada una (por ejemplo Trompa o Llantas) y cargale las opciones con título, foto y descripción. Cada piloto va a tener que elegir obligatoriamente una opción de cada grupo que aplique a su auto. Si el mod no tiene opciones, dejá esta sección vacía.</p>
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
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          {groupForm.id ? <button type="button" onClick={() => setGroupForm(emptyGroupForm)} className="border border-racing-border px-4 py-3 text-xs font-bold uppercase text-gray-400 hover:text-white">Cancelar edición</button> : null}
          <button type="button" onClick={saveGroup} disabled={saving || !groupForm.titulo.trim()} className="inline-flex items-center justify-center gap-2 bg-cyan-300 px-5 py-3 text-xs font-bold uppercase text-black transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"><PlusIcon className="h-4 w-4"/>{saving ? 'Guardando...' : groupForm.id ? 'Guardar grupo' : 'Crear grupo'}</button>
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
                  <button type="button" onClick={() => setGroupForm({ id: group.id, titulo: group.titulo, descripcion: group.descripcion, autos: group.autos, habilitado: group.habilitado })} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-400 hover:border-cyan-300 hover:text-cyan-300" aria-label={`Modificar ${group.titulo}`}><PencilSquareIcon className="h-4 w-4"/></button>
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
                        <button type="button" onClick={() => updateItemForm(group.id, { id: item.id, titulo: item.titulo, descripcion: item.descripcion, foto: null })} className="flex-1 border border-racing-border px-3 py-1.5 text-xs font-bold uppercase text-gray-300 hover:border-cyan-300 hover:text-cyan-300">Modificar</button>
                        <button type="button" onClick={() => deleteItem(group.id, item)} disabled={saving} className="inline-flex h-8 w-8 items-center justify-center border border-racing-border text-gray-500 hover:border-racing-red hover:text-racing-red" aria-label={`Eliminar ${item.titulo}`}><TrashIcon className="h-4 w-4"/></button>
                      </div>
                    </div>
                  </div>
                ))}
                {!group.opciones.length ? <p className="flex items-center gap-2 border border-dashed border-yellow-400/40 px-3 py-6 text-sm text-yellow-200 sm:col-span-2 xl:col-span-4"><PhotoIcon className="h-5 w-5 shrink-0"/>Este grupo todavía no tiene opciones, así que no aparece en el formulario. Cargale al menos una.</p> : null}
              </div>

              <div className="border-t border-racing-border bg-black/20 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">{form.id ? 'Modificar opción' : `Agregar opción a ${group.titulo}`}</p>
                <div className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-[1fr_1.4fr_1.2fr_auto] 2xl:items-end">
                  <label><span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Título</span><input value={form.titulo} onChange={event => updateItemForm(group.id, { titulo: event.target.value })} className="input-field mt-1.5" placeholder="Ej.: Trompa 2024"/></label>
                  <label><span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Descripción <span className="normal-case text-gray-600">(opcional)</span></span><input value={form.descripcion} onChange={event => updateItemForm(group.id, { descripcion: event.target.value })} className="input-field mt-1.5" placeholder="Ej.: Frente con toma de aire baja"/></label>
                  <label><span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Foto {form.id ? <span className="normal-case text-gray-600">(opcional al modificar)</span> : null}</span><input key={fileInputKeys[group.id] || 0} type="file" accept={imageAccept} onChange={event => updateItemForm(group.id, { foto: event.target.files?.[0] || null })} className="input-field mt-1.5 py-1.5 text-xs file:mr-3 file:border-0 file:bg-cyan-300 file:px-3 file:py-1.5 file:font-semibold file:text-black"/></label>
                  <div className="flex gap-2 md:col-span-2 md:justify-end 2xl:col-span-1">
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
