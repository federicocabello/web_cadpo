import { useState } from 'react';
import { PhotoIcon, TrashIcon } from '@heroicons/react/24/outline';
import { carsApi } from '../services/api';

// Imagen general de un auto dentro del formulario de inscripción. Se guarda apenas se elige y queda para los próximos campeonatos.
export default function CarPhotoField({ car, onChange }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const run = async action => {
    setSaving(true);
    setError('');
    try {
      const response = await action();
      onChange(car.id, response.data.data.foto);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'No se pudo guardar la imagen.');
    } finally {
      setSaving(false);
    }
  };

  const upload = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) run(() => carsApi.uploadPhoto(car.id, file));
  };

  return (
    <div className="mt-3 border-t border-racing-border/70 pt-3">
      {car.foto ? <img src={car.foto} alt={`${car.marca} ${car.modelo}`} loading="lazy" className="mb-3 aspect-video w-full object-cover" /> : null}
      <div className="flex gap-2">
        <label className={`flex min-h-10 flex-1 items-center justify-center gap-2 border border-racing-border bg-black/30 px-3 text-sm font-semibold transition-colors focus-within:border-white hover:border-gray-400 hover:text-white ${saving ? 'pointer-events-none text-gray-500' : 'cursor-pointer text-gray-300'}`}>
          <PhotoIcon className="h-5 w-5 shrink-0" />{saving ? 'Guardando...' : car.foto ? 'Cambiar imagen' : 'Cargar imagen'}
          <input type="file" accept="image/avif,image/webp,image/jpeg,image/png" onChange={upload} disabled={saving} className="sr-only" aria-label={`Imagen de ${car.marca} ${car.modelo}`} />
        </label>
        {car.foto ? <button type="button" onClick={() => run(() => carsApi.removePhoto(car.id))} disabled={saving} aria-label={`Quitar la imagen de ${car.marca} ${car.modelo}`} title="Quitar imagen" className="flex min-h-10 w-10 items-center justify-center border border-racing-border text-gray-400 transition-colors hover:border-racing-red hover:text-white disabled:opacity-50"><TrashIcon className="h-5 w-5" /></button> : null}
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-red-300">{error}</p> : null}
    </div>
  );
}
