import { useState } from 'react';
import { eventsApi } from '../services/api';
import { failedNotice, savedNotice, saveErrorText } from '../utils/saveNotice';

const SESSIONS = [
  { key: 'qualy_sprint', label: 'Clasificación Sprint' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'qualy_final', label: 'Clasificación Final' },
  { key: 'final', label: 'Final' },
];
const savedNotes = round => Object.fromEntries(SESSIONS.map(({ key }) => [key, round[`nota_${key}`] || '']));

// Una nota por tanda: aparece debajo del encabezado de esa tanda en Resultados. Vacía, no se muestra nada.
// Se monta con key={fecha} para empezar de cero al cambiar de fecha.
export default function ResultNoteField({ round, onSaved, onNotice }) {
  const saved = savedNotes(round);
  const [notes, setNotes] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const changed = SESSIONS.filter(({ key }) => notes[key].trim() !== saved[key]);

  const save = async event => {
    event.preventDefault();
    if (saving || !changed.length) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await eventsApi.updateResultNotes(round.idcampeonato, round.ronda, Object.fromEntries(changed.map(({ key }) => [key, notes[key]])));
      onSaved(response.data.data);
      setNotes(savedNotes({ ...round, ...response.data.data }));
      setMessage(`${response.data.message}.`);
      onNotice(savedNotice(`${response.data.message}.`));
    } catch (error) {
      const text = saveErrorText(error, 'No se pudieron guardar las notas.');
      setMessage(text);
      onNotice(failedNotice(text));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-3 border border-white/15 bg-white/[0.03] p-2.5">
      <h3 className="font-racing text-sm font-bold uppercase text-white">Notas por tanda · Fecha {round.ronda}</h3>
      <p className="text-xs text-gray-400">Cada una aparece debajo del encabezado de su tanda. Las que dejes vacías no se muestran.</p>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {SESSIONS.map(({ key, label }) => (
          <label key={key}>
            <span className="block text-xs font-semibold text-gray-200">{label}</span>
            <textarea value={notes[key]} onChange={event => { const { value } = event.target; setNotes(current => ({ ...current, [key]: value })); setMessage(''); }} maxLength={1000} rows={2} disabled={saving} className="input-field mt-1 min-h-16 resize-y py-2 text-sm" />
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!changed.length || saving} className="btn-primary h-9 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-40">{saving ? 'Guardando...' : 'Guardar notas'}</button>
        <span role="status" className="text-xs font-semibold text-gray-300">{message || (changed.length ? 'Hay cambios sin guardar.' : '')}</span>
      </div>
    </form>
  );
}
