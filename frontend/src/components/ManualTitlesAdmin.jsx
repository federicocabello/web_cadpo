import { useEffect, useMemo, useState } from 'react';
import { PlusIcon, TrashIcon, TrophyIcon } from '@heroicons/react/24/outline';
import { statisticsApi } from '../services/api';

const OTHER = 'otra';
const emptyForm = () => ({ search: '', idpiloto: '', idcategoria: '', categoria_texto: '', anio: '', detalle: '' });
const normalize = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-AR');

// Títulos de campeonatos cuyos resultados se perdieron: suman en Estadísticas sin resultados en la web.
export default function ManualTitlesAdmin({ drivers = [], categories = [] }) {
  const [titles, setTitles] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    statisticsApi.getManualTitles()
      .then(response => setTitles(response.data.data || []))
      .catch(error => setMessage(error.response?.data?.error || 'No se pudieron cargar los títulos.'))
      .finally(() => setLoading(false));
  }, []);

  const sortedDrivers = useMemo(() => [...drivers].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es-AR')), [drivers]);
  const driverOptions = useMemo(() => {
    const search = normalize(form.search).trim();
    const list = search ? sortedDrivers.filter(driver => normalize(driver.nombre).includes(search)) : sortedDrivers;
    // El elegido sigue en la lista aunque no coincida con lo que se escribió.
    const chosen = sortedDrivers.find(driver => String(driver.id) === String(form.idpiloto));
    return chosen && !list.includes(chosen) ? [chosen, ...list] : list;
  }, [form.idpiloto, form.search, sortedDrivers]);
  const sortedCategories = useMemo(() => [...categories].sort((a, b) => String(a.categoria).localeCompare(String(b.categoria), 'es-AR')), [categories]);
  const update = changes => setForm(current => ({ ...current, ...changes }));

  const submit = async event => {
    event.preventDefault();
    setMessage('');
    if (!form.idpiloto) { setMessage('Elegí un piloto.'); return; }
    if (!form.idcategoria) { setMessage('Elegí una categoría.'); return; }
    if (form.idcategoria === OTHER && !form.categoria_texto.trim()) { setMessage('Escribí el nombre del campeonato.'); return; }
    if (!form.anio) { setMessage('Completá el año.'); return; }
    setSaving(true);
    try {
      const response = await statisticsApi.createManualTitle({
        idpiloto: Number(form.idpiloto),
        idcategoria: form.idcategoria === OTHER ? null : Number(form.idcategoria),
        categoria_texto: form.idcategoria === OTHER ? form.categoria_texto.trim() : '',
        anio: Number(form.anio),
        detalle: form.detalle.trim(),
      });
      setTitles(response.data.data || []);
      setForm(emptyForm());
      setMessage('Título agregado.');
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar el título.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async title => {
    if (!window.confirm(`¿Eliminar el título ${title.categoria || title.categoria_texto} ${title.anio} de ${title.nombre}?`)) return;
    try {
      const response = await statisticsApi.removeManualTitle(title.id);
      setTitles(response.data.data || []);
      setMessage('Título eliminado.');
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo eliminar el título.');
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <form onSubmit={submit} className="card-glass space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-racing text-2xl font-bold uppercase"><TrophyIcon className="h-6 w-6 text-yellow-300" />Títulos históricos</h2>
          <p className="mt-1 text-sm text-gray-400">Campeones de campeonatos cuyos resultados no están en la web. Suman en la tabla de títulos de Estadísticas y en la ficha del piloto.</p>
        </div>
        <label className="block text-sm text-gray-300">Piloto
          <input type="search" value={form.search} onChange={event => update({ search: event.target.value })} placeholder="Buscar por nombre" className="input-field mt-2" />
          <select value={form.idpiloto} onChange={event => update({ idpiloto: event.target.value })} className="input-field mt-2" required>
            <option value="">Elegí un piloto ({driverOptions.length})</option>
            {driverOptions.map(driver => <option key={driver.id} value={driver.id}>{driver.nombre}</option>)}
          </select>
        </label>
        <label className="block text-sm text-gray-300">Categoría
          <select value={form.idcategoria} onChange={event => update({ idcategoria: event.target.value })} className="input-field mt-2" required>
            <option value="">Elegí una categoría</option>
            {sortedCategories.map(category => <option key={category.id} value={category.id}>{category.categoria}</option>)}
            <option value={OTHER}>Otra (escribir el nombre)</option>
          </select>
        </label>
        {form.idcategoria === OTHER ? (
          <label className="block text-sm text-gray-300">Nombre del campeonato
            <input value={form.categoria_texto} maxLength={120} onChange={event => update({ categoria_texto: event.target.value })} placeholder="Ej.: Fórmula Renault" className="input-field mt-2" />
          </label>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-[120px_minmax(0,1fr)]">
          <label className="block text-sm text-gray-300">Año
            <input type="number" min="1990" max={new Date().getFullYear() + 1} value={form.anio} onChange={event => update({ anio: event.target.value })} className="input-field mt-2" required />
          </label>
          <label className="block text-sm text-gray-300">Detalle (opcional)
            <input value={form.detalle} maxLength={160} onChange={event => update({ detalle: event.target.value })} placeholder="Ej.: Temporada 2 · Apertura" className="input-field mt-2" />
          </label>
        </div>
        <button type="submit" disabled={saving} className="btn-primary w-full justify-center disabled:opacity-60"><PlusIcon className="h-5 w-5" />{saving ? 'Guardando…' : 'Agregar título'}</button>
        {message ? <p className="text-sm text-gray-300" role="status">{message}</p> : null}
      </form>

      <section className="card-glass overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-racing-border px-5 py-4 sm:px-6">
          <h3 className="font-racing text-lg font-bold uppercase">Títulos cargados a mano</h3>
          <span className="text-sm text-gray-400">{titles.length}</span>
        </header>
        {loading ? <p className="p-6 text-sm text-gray-400">Cargando…</p> : titles.length ? (
          <ul className="divide-y divide-racing-border">
            {titles.map(title => (
              <li key={title.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                {title.categoria_logo ? <img src={title.categoria_logo} alt="" className="h-9 w-10 shrink-0 object-contain" /> : <TrophyIcon className="h-7 w-7 shrink-0 text-yellow-300" />}
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-white">{title.nombre}</strong>
                  <span className="block truncate text-xs text-gray-400">{[title.categoria || title.categoria_texto, title.detalle, title.anio].filter(Boolean).join(' · ')}</span>
                </span>
                <button type="button" onClick={() => remove(title)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-white/10 text-gray-400 transition-colors hover:border-red-400/60 hover:text-red-300" aria-label={`Eliminar título de ${title.nombre}`} title="Eliminar">
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="p-6 text-sm text-gray-400">Todavía no hay títulos cargados a mano.</p>}
      </section>
    </div>
  );
}
