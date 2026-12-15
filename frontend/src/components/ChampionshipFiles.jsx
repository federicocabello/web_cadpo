import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownTrayIcon, ArrowUpTrayIcon, DocumentIcon, EyeIcon, FilmIcon, FolderOpenIcon,
  MusicalNoteIcon, PhotoIcon, TrashIcon, XMarkIcon, ArchiveBoxIcon,
} from '@heroicons/react/24/outline';
import { championshipFilesApi } from '../services/api';

// Archivos privados del campeonato: solo se ven acá, en Administración.
const CHUNK_SIZE = 8 * 1024 * 1024;

const kindOf = name => {
  const extension = String(name || '').split('.').pop().toLowerCase();
  if (['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp', 'heic', 'svg'].includes(extension)) return 'image';
  if (['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v'].includes(extension)) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(extension)) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'acd', 'kn5'].includes(extension)) return 'archive';
  return extension === 'pdf' ? 'pdf' : 'file';
};

const KIND_ICON = { image: PhotoIcon, video: FilmIcon, audio: MusicalNoteIcon, archive: ArchiveBoxIcon, pdf: DocumentIcon, file: DocumentIcon };
const KIND_COLOR = { image: 'text-sky-300', video: 'text-fuchsia-300', audio: 'text-amber-300', archive: 'text-emerald-300', pdf: 'text-racing-red', file: 'text-gray-400' };
// El navegador puede abrir estos tipos en una pestaña; el resto solo se descarga.
const VIEWABLE = new Set(['image', 'video', 'audio', 'pdf']);

export const formatBytes = bytes => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return `${size.toLocaleString('es-AR', { maximumFractionDigits: size < 10 ? 1 : 0 })} ${units[unit]}`;
};

const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const uploadOne = async (championshipId, file, onProgress) => {
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
  const init = await championshipFilesApi.initUpload(championshipId, {
    nombre_original: file.name, tamano: file.size, total_chunks: totalChunks, chunk_size: CHUNK_SIZE,
  });
  const { uploadId } = init.data.data;
  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * CHUNK_SIZE;
    const data = new FormData();
    data.append('index', String(index));
    data.append('chunk', file.slice(start, Math.min(file.size, start + CHUNK_SIZE)), `${file.name}.part-${index + 1}`);
    let attempt = 0;
    while (true) {
      try {
        await championshipFilesApi.uploadChunk(championshipId, uploadId, data, event => {
          onProgress(Math.min(99, ((start + Number(event.loaded || 0)) / file.size) * 100));
        });
        break;
      } catch (error) {
        attempt += 1;
        if (attempt >= 3 || (error.response?.status && error.response.status < 500)) throw error;
      }
    }
    onProgress(Math.min(99, ((index + 1) / totalChunks) * 100));
  }
  await championshipFilesApi.completeUpload(championshipId, uploadId);
  onProgress(100);
};

export default function ChampionshipFiles({ championship, onClose, onChanged }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [queue, setQueue] = useState([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const uploading = queue.some(item => item.status === 'waiting' || item.status === 'uploading');

  const load = useCallback(async () => {
    try {
      const response = await championshipFilesApi.list(championship.id);
      setFiles(response.data.data || []);
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudieron cargar los archivos.');
    } finally {
      setLoading(false);
    }
  }, [championship.id]);

  useEffect(() => { load(); }, [load]);

  const close = useCallback(() => {
    if (uploading && !window.confirm('Hay archivos subiéndose. Si cerrás, se cortan. ¿Cerrar igual?')) return;
    onClose();
  }, [uploading, onClose]);

  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') close(); };
    const onBeforeUnload = event => { if (uploading) { event.preventDefault(); event.returnValue = ''; } };
    document.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onBeforeUnload);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.body.style.overflow = overflow;
    };
  }, [close, uploading]);

  // Los archivos se suben de a uno, en bloques; si uno falla, sigue con el próximo.
  const addFiles = async list => {
    const picked = Array.from(list || []).filter(file => file.size > 0);
    if (!picked.length) return;
    const items = picked.map((file, index) => ({ key: `${Date.now()}-${index}-${file.name}`, file, progress: 0, status: 'waiting', error: '' }));
    setQueue(previous => [...previous.filter(item => item.status !== 'done'), ...items]);
    setMessage('');
    for (const item of items) {
      const update = patch => setQueue(previous => previous.map(entry => (entry.key === item.key ? { ...entry, ...patch } : entry)));
      update({ status: 'uploading' });
      try {
        await uploadOne(championship.id, item.file, progress => update({ progress }));
        update({ status: 'done', progress: 100 });
        await load();
        onChanged?.();
      } catch (error) {
        update({ status: 'error', error: error.response?.data?.error || 'Se cortó la subida. Probá de nuevo.' });
      }
    }
  };

  const openFile = async (file, view) => {
    // La pestaña se abre antes del pedido para que el navegador no la bloquee.
    const tab = view ? window.open('', '_blank') : null;
    try {
      const response = await championshipFilesApi.link(championship.id, file.id);
      const url = response.data.data.url;
      if (view) {
        if (tab) tab.location.href = `${url}?ver=1`;
        else window.open(`${url}?ver=1`, '_blank', 'noopener');
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.nombre_original;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      tab?.close();
      setMessage(error.response?.data?.error || 'No se pudo abrir el archivo.');
    }
  };

  const removeFile = async file => {
    if (!window.confirm(`¿Eliminar "${file.nombre_original}"? No se puede deshacer.`)) return;
    try {
      await championshipFilesApi.remove(championship.id, file.id);
      setFiles(previous => previous.filter(item => item.id !== file.id));
      onChanged?.();
    } catch (error) {
      setMessage(error.response?.data?.error || 'No se pudo eliminar el archivo.');
    }
  };

  const totalSize = files.reduce((sum, file) => sum + Number(file.tamano || 0), 0);
  const title = [championship.categoria, championship.temporada ? `T${championship.temporada}` : '', championship.anio].filter(Boolean).join(' · ');

  return (
    <div className="fixed inset-0 z-[200] flex overflow-y-auto bg-black/85 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label={`Archivos de ${title}`} onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="m-auto flex w-full max-w-5xl flex-col border border-racing-border bg-racing-card shadow-racing">
        <header className="flex items-start gap-4 border-b border-racing-border px-4 py-4 sm:px-6">
          {championship.categoria_logo ? <img src={championship.categoria_logo} alt="" className="h-12 w-14 shrink-0 object-contain" /> : <FolderOpenIcon className="h-10 w-10 shrink-0 text-racing-red" />}
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-racing-red">Archivos del campeonato · privados</p>
            <h2 className="truncate font-racing text-2xl font-bold uppercase text-white">{title}</h2>
            <p className="text-xs text-gray-500">{files.length} {files.length === 1 ? 'archivo' : 'archivos'} · {formatBytes(totalSize)} · solo se ven desde Administración</p>
          </div>
          <button type="button" onClick={close} className="btn-secondary px-3 py-2" aria-label="Cerrar"><XMarkIcon className="h-5 w-5" /></button>
        </header>

        <div className="space-y-4 p-4 sm:p-6">
          <div
            onDragOver={event => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}
            className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed px-4 py-7 text-center transition-colors ${dragging ? 'border-racing-red bg-racing-red/10' : 'border-racing-border bg-racing-dark'}`}
          >
            <ArrowUpTrayIcon className="h-8 w-8 text-racing-red" />
            <p className="text-sm text-gray-300">Arrastrá archivos acá o</p>
            <button type="button" onClick={() => inputRef.current?.click()} className="btn-primary px-4 py-2 text-sm">Elegir archivos</button>
            <p className="text-xs text-gray-500">Cualquier tipo y tamaño: fotos, videos, documentos, carpetas comprimidas.</p>
            <input ref={inputRef} type="file" multiple className="hidden" onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
          </div>

          {queue.length > 0 && (
            <ul className="space-y-2" aria-label="Subidas">
              {queue.map(item => (
                <li key={item.key} className="border border-racing-border bg-black/30 px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-gray-200">{item.file.name}</span>
                    <span className={`shrink-0 text-xs tabular-nums ${item.status === 'error' ? 'text-red-300' : item.status === 'done' ? 'text-emerald-300' : 'text-gray-400'}`}>
                      {item.status === 'waiting' ? 'En espera' : item.status === 'done' ? 'Listo' : item.status === 'error' ? 'Error' : `${Math.round(item.progress)}%`} · {formatBytes(item.file.size)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden bg-white/10">
                    <div className={`h-full origin-left transition-transform duration-200 ${item.status === 'error' ? 'bg-red-400' : item.status === 'done' ? 'bg-emerald-400' : 'bg-racing-red'}`} style={{ transform: `scaleX(${(item.status === 'error' ? 100 : item.progress) / 100})` }} />
                  </div>
                  {item.error ? <p className="mt-1 text-xs text-red-300">{item.error}</p> : null}
                </li>
              ))}
            </ul>
          )}

          {message ? <p className="border border-racing-red/30 bg-racing-red/10 px-4 py-3 text-sm text-gray-200">{message}</p> : null}

          {loading ? (
            <div className="flex h-32 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div>
          ) : files.length ? (
            <ul className="divide-y divide-racing-border border border-racing-border" aria-label="Archivos cargados">
              {files.map(file => {
                const kind = kindOf(file.nombre_original);
                const Icon = KIND_ICON[kind];
                return (
                  <li key={file.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/[0.03]">
                    <Icon className={`h-6 w-6 shrink-0 ${KIND_COLOR[kind]}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white" title={file.nombre_original}>{file.nombre_original}</p>
                      <p className="text-xs text-gray-500">{formatBytes(file.tamano)} · {formatDate(file.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {VIEWABLE.has(kind) ? (
                        <button type="button" onClick={() => openFile(file, true)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-racing-border text-gray-400 hover:border-white hover:text-white" aria-label={`Ver ${file.nombre_original}`} title="Ver"><EyeIcon className="h-4 w-4" /></button>
                      ) : null}
                      <button type="button" onClick={() => openFile(file, false)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-racing-border text-gray-400 hover:border-sky-300 hover:text-sky-300" aria-label={`Descargar ${file.nombre_original}`} title="Descargar"><ArrowDownTrayIcon className="h-4 w-4" /></button>
                      <button type="button" onClick={() => removeFile(file)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-racing-border text-gray-400 hover:border-racing-red hover:text-racing-red" aria-label={`Eliminar ${file.nombre_original}`} title="Eliminar"><TrashIcon className="h-4 w-4" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="border border-dashed border-racing-border py-8 text-center text-sm text-gray-500">Este campeonato todavía no tiene archivos.</p>
          )}
        </div>
      </div>
    </div>
  );
}
