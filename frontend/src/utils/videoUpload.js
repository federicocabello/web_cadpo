import { fixMp4AudioTiming } from './mp4AudioTiming';

const CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_ATTEMPTS = 3;
const MAX_VIDEO_SIZE = 1024 * 1024 * 1024;

// Detecta los videos que el navegador no puede mostrar (por ejemplo, algunos grabados en H.265).
const canPlayVideo = file => new Promise(resolve => {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  let timer;
  const finish = result => {
    window.clearTimeout(timer);
    video.onloadedmetadata = null;
    video.onerror = null;
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
    resolve(result);
  };
  timer = window.setTimeout(() => finish(false), 15000);
  video.preload = 'metadata';
  video.muted = true;
  video.onloadedmetadata = () => finish(video.videoWidth > 0);
  video.onerror = () => finish(false);
  video.src = url;
});

// Los MP4 partidos en fragmentos (moof), comunes en videos descargados, se ven bien en la PC
// pero en la web el navegador tiene que recorrerlos enteros antes de empezar a reproducir.
const isFragmentedMp4 = async file => {
  let position = 0;
  while (position + 8 <= file.size) {
    const view = new DataView(await file.slice(position, position + 16).arrayBuffer());
    const type = String.fromCharCode(...new Uint8Array(view.buffer, 4, 4));
    if (type === 'moof') return true;
    let size = view.getUint32(0);
    if (size === 1 && view.byteLength >= 16) size = Number(view.getBigUint64(8));
    if (size < 8) return false;
    position += size;
  }
  return false;
};

// Rearma el archivo con el índice adelante, sin volver a codificarlo: misma calidad y casi el mismo peso.
const repackMp4 = async file => {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import('mediabunny');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const conversion = await Conversion.init({ input, output });
  if (!conversion.isValid || conversion.discardedTracks.some(({ track }) => track.type === 'video' || track.type === 'audio')) {
    throw new Error('El video tiene pistas que no se pueden convertir');
  }
  await conversion.execute();
  return new File([fixMp4AudioTiming(output.target.buffer)], file.name, { type: 'video/mp4', lastModified: file.lastModified });
};

// Devuelve el archivo listo para subir o el motivo por el que no sirve.
export const prepareVideo = async original => {
  if (!/\.(mp4|webm)$/i.test(original.name)) return { problem: 'tiene que ser MP4 o WebM' };
  if (original.size > MAX_VIDEO_SIZE) return { problem: 'supera 1 GB' };
  let file = original;
  if (/\.mp4$/i.test(original.name) && await isFragmentedMp4(original)) {
    try {
      file = await repackMp4(original);
    } catch (error) {
      console.error('Error convirtiendo el video:', error);
      return { problem: 'no se pudo convertir para la web; exportalo como MP4 (H.264) y volvé a elegirlo' };
    }
  }
  if (!await canPlayVideo(file)) return { problem: 'no se puede reproducir en el navegador; exportalo como MP4 (H.264)' };
  return { file };
};

export const uploadVideoInChunks = async ({ file, init, sendChunk, complete, onProgress }) => {
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const response = await init({ nombre_original: file.name, tamano: file.size, total_chunks: totalChunks, chunk_size: CHUNK_SIZE });
  const { uploadId } = response.data.data;
  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * CHUNK_SIZE;
    const data = new FormData();
    data.append('index', String(index));
    data.append('chunk', file.slice(start, start + CHUNK_SIZE), `${file.name}.part-${index + 1}`);
    for (let attempt = 1; ; attempt += 1) {
      try {
        await sendChunk(uploadId, data, event => onProgress(Math.min(99, Math.round(((start + Number(event.loaded || 0)) / file.size) * 100))));
        break;
      } catch (error) {
        if (attempt >= MAX_ATTEMPTS || (error.response?.status && error.response.status < 500)) throw error;
      }
    }
  }
  return complete(uploadId);
};
