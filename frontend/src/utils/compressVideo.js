// Recomprime un video en el navegador antes de subirlo (más liviano y en 720p como máximo).
// Usa las herramientas propias del navegador: reproduce el video sin sonido sobre un canvas y
// lo graba con MediaRecorder, así que tarda lo mismo que dura el video. Si algo falla, si el
// navegador no lo permite o si el resultado no queda más chico, devuelve el archivo original.

const pickMimeType = () => {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  return ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type)) || '';
};

const loadVideo = (video, url) => new Promise((resolve, reject) => {
  video.onloadedmetadata = () => resolve();
  video.onerror = () => reject(new Error('El navegador no pudo leer el video.'));
  video.src = url;
});

export const compressVideo = async (file, { maxHeight = 720, frameRate = 30, bitrate = 1_500_000, onProgress } = {}) => {
  const mimeType = pickMimeType();
  const canvas = document.createElement('canvas');
  if (!file || !mimeType || typeof canvas.captureStream !== 'function') return file;

  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  // Fuera de la pantalla, el navegador casi no decodifica cuadros: se agrega invisible a la página.
  video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
  let recorder = null;
  let timeoutId = null;
  let intervalId = null;
  let onHidden = null;
  try {
    await loadVideo(video, url);
    const { videoWidth, videoHeight, duration } = video;
    if (document.hidden || !videoWidth || !videoHeight || !Number.isFinite(duration) || duration <= 0) return file;

    // Si ya es liviano y no supera la altura máxima, no vale la pena recomprimirlo.
    const currentBitrate = (file.size * 8) / duration;
    if (videoHeight <= maxHeight && currentBitrate <= bitrate * 1.3) return file;

    const scale = Math.min(1, maxHeight / videoHeight);
    canvas.width = Math.max(2, Math.round((videoWidth * scale) / 2) * 2);
    canvas.height = Math.max(2, Math.round((videoHeight * scale) / 2) * 2);
    const context = canvas.getContext('2d');
    const stream = canvas.captureStream(frameRate);
    const chunks = [];
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });

    const drawFrame = () => {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      onProgress?.(Math.min(99, Math.round((video.currentTime / duration) * 100)));
    };

    const finished = new Promise((resolve, reject) => {
      video.onended = resolve;
      video.onerror = () => reject(new Error('Se cortó la lectura del video.'));
      // Con la pestaña oculta el navegador frena el video y la grabación saldría salteada.
      onHidden = () => { if (document.hidden) reject(new Error('Se cambió de pestaña durante la compresión.')); };
      document.addEventListener('visibilitychange', onHidden);
      timeoutId = window.setTimeout(() => reject(new Error('La compresión tardó demasiado.')), (duration * 3 + 15) * 1000);
    });

    drawFrame();
    await video.play();
    recorder.start(1000);
    intervalId = window.setInterval(drawFrame, 1000 / frameRate);
    await finished;
    drawFrame();
    recorder.stop();
    await stopped;

    const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
    if (!blob.size || blob.size >= file.size) return file;
    onProgress?.(100);
    const extension = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    const baseName = String(file.name || 'video').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${extension}`, { type: blob.type });
  } catch (error) {
    console.warn('No se pudo comprimir el video, se sube el original:', error.message);
    return file;
  } finally {
    window.clearTimeout(timeoutId);
    window.clearInterval(intervalId);
    if (onHidden) document.removeEventListener('visibilitychange', onHidden);
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch { /* ya estaba detenido */ }
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
};

export default compressVideo;
