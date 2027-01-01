import { useEffect, useState } from 'react';
import { MegaphoneIcon } from '@heroicons/react/24/outline';
import { siteApi } from '../services/api';
import Switch from './Switch';
import { WRAPPED_BANNERS, WrappedBannerContent, isWrappedBannerActive, readWrappedBanner, wrappedBannerClass } from './WrappedBanner';

const toLocalInput = iso => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = value => (value ? new Date(value).toISOString() : '');
const formatDate = iso => `${new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} hs`;

const toForm = (type, settings) => {
  const { texto, detalle, desde, hasta } = readWrappedBanner(type, settings);
  return { texto, detalle, desde: toLocalInput(desde), hasta: toLocalInput(hasta) };
};

// Placa animada del Inicio: se prende o se apaga, y se editan su texto y las fechas en que aparece.
// type: 'anual' o 'historico'. estreno: fecha de estreno del Wrapped que anuncia, para avisar si la placa sale antes.
export default function WrappedBannerAdmin({ type, title, estreno }) {
  const { clave } = WRAPPED_BANNERS[type];
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(() => toForm(type, {}));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    siteApi.getSettings()
      .then(response => { setSettings(response.data.data || {}); setForm(toForm(type, response.data.data || {})); })
      .catch(() => setMessage('No se pudo leer la configuración de la placa.'));
  }, [type]);

  const save = async (changes, success) => {
    setSaving(true);
    setMessage('');
    try {
      const response = await siteApi.updateSettings(changes);
      setSettings(response.data.data || {});
      setMessage(success);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo guardar la placa.');
    } finally {
      setSaving(false);
    }
  };

  const submit = event => {
    event.preventDefault();
    if (!form.texto.trim()) { setMessage('Escribí el texto de la placa.'); return; }
    if (form.desde && form.hasta && form.desde >= form.hasta) { setMessage('La fecha "hasta" tiene que ser posterior a la fecha "desde".'); return; }
    save({
      [`${clave}_texto`]: form.texto.trim(),
      [`${clave}_detalle`]: form.detalle.trim(),
      [`${clave}_desde`]: toIso(form.desde),
      [`${clave}_hasta`]: toIso(form.hasta),
    }, 'Placa guardada.');
  };

  const { on, desde, hasta } = readWrappedBanner(type, settings);
  const change = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  const now = Date.now();
  let status = 'Leyendo…';
  if (settings) {
    if (!on) status = 'Apagada: no se ve en la web.';
    else if (!settings.wrapped) status = 'Prendida, pero no se ve porque Wrapped está deshabilitado arriba.';
    else if (isWrappedBannerActive(type, settings, now)) status = hasta ? `Se está viendo en el Inicio hasta el ${formatDate(hasta)}.` : 'Se está viendo en el Inicio.';
    else if (desde && Date.parse(desde) > now) status = `Programada: aparece el ${formatDate(desde)}.`;
    else status = 'Ya terminó: pasó la fecha "hasta".';
  }
  const release = estreno ? Date.parse(estreno) : 0;
  const early = release > now && (!desde || Date.parse(desde) < release);

  return (
    <section className="card-glass p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-racing text-lg font-bold uppercase"><MegaphoneIcon className="h-5 w-5 text-fuchsia-300" />{title}</h3>
          <p className="mt-1 text-sm text-gray-400">{status}</p>
          {early ? <p className="mt-1 text-sm text-amber-300">Se estrena el {formatDate(estreno)}. Poné esa fecha en "Aparece desde" para que la placa no salga antes.</p> : null}
        </div>
        <Switch on={on} label={title} texts={['Prendida', 'Apagada']} disabled={!settings || saving} onChange={() => save({ [clave]: !on }, on ? 'Placa apagada.' : 'Placa prendida.')} />
      </div>

      <div className={`${wrappedBannerClass(type)} mt-5`} role="img" aria-label={`Vista previa: ${form.texto}`}>
        <WrappedBannerContent type={type} texto={form.texto} detalle={form.detalle} />
      </div>

      <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-gray-300">Texto principal
          <input name="texto" value={form.texto} onChange={change} maxLength={45} required className="input-field mt-2" />
        </label>
        <label className="text-sm text-gray-300">Texto secundario <span className="text-gray-500">(opcional)</span>
          <input name="detalle" value={form.detalle} onChange={change} maxLength={60} className="input-field mt-2" />
        </label>
        <label className="text-sm text-gray-300">Aparece desde <span className="text-gray-500">(vacío: apenas la prendas)</span>
          <input type="datetime-local" name="desde" value={form.desde} onChange={change} className="input-field mt-2" />
        </label>
        <label className="text-sm text-gray-300">Hasta <span className="text-gray-500">(vacío: hasta que la apagues)</span>
          <input type="datetime-local" name="hasta" value={form.hasta} onChange={change} className="input-field mt-2" />
        </label>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button type="submit" disabled={!settings || saving} className="btn-primary px-5 py-3 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar textos y fechas'}</button>
          {message ? <p className="text-sm text-gray-200" role="status">{message}</p> : null}
        </div>
      </form>
    </section>
  );
}
