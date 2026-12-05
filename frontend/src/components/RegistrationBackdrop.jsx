import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PlayIcon, StopIcon } from '@heroicons/react/24/solid';
import { emptyRegistrationBackgrounds } from '../utils/registrationBackgrounds';

const PHOTO_MS = 4000;
const FADE_MS = 1200;
const MIN_SECONDS_LEFT = 30;
const SEEK_TIMEOUT_MS = 10000;

// Arranca en cualquier punto del video, dejando al menos medio minuto por delante.
const randomStart = duration => Number.isFinite(duration) ? Math.random() * Math.max(0, duration - MIN_SECONDS_LEFT) : 0;
const randomVideoIndex = (videos, excluded = null) => {
  const options = videos.map((_, index) => index).filter(index => index !== excluded);
  return options.length ? options[Math.floor(Math.random() * options.length)] : null;
};

const isOtherAudioPlaying = () => [...document.querySelectorAll('audio')].some(audio => !audio.paused && !audio.muted);

function PhotoSlides({ photos, paused, showControls }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * photos.length));
  const [shown, setShown] = useState('');
  const [previous, setPrevious] = useState('');
  const url = photos[index % photos.length];
  const ready = shown === url;

  // El tiempo corre desde que la foto terminó de cargar.
  useEffect(() => {
    if (paused || !ready || photos.length < 2) return undefined;
    new Image().src = photos[(photos.indexOf(url) + 1) % photos.length];
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % photos.length), PHOTO_MS);
    return () => window.clearTimeout(timer);
  }, [paused, photos, ready, url]);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = window.setTimeout(() => setPrevious(url), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [ready, url]);

  return (
    <>
      {previous && previous !== url ? <img key={previous} src={previous} alt="" className="absolute inset-0 h-full w-full object-cover"/> : null}
      <img
        key={url}
        src={url}
        alt=""
        onLoad={() => setShown(url)}
        onError={() => { if (photos.length > 1) window.setTimeout(() => setIndex(current => photos[current % photos.length] === url ? (current + 1) % photos.length : current), PHOTO_MS); }}
        className={`absolute inset-0 h-full w-full object-cover ${ready ? previous === url ? '' : 'registration-background-transition' : 'opacity-0'}`}
      />
      {showControls && photos.length > 1 ? (
        <div className="absolute bottom-3 left-4 right-4 z-20 flex justify-end gap-1.5 overflow-x-auto">
          {photos.map((photo, photoIndex) => <button key={photo} type="button" onClick={() => setIndex(photoIndex)} aria-label={`Mostrar imagen ${photoIndex + 1}`} className={`h-1.5 shrink-0 transition-all ${photo === url ? 'w-8 bg-yellow-300' : 'w-3 bg-white/40 hover:bg-white/70'}`}/>)}
        </div>
      ) : null}
    </>
  );
}

function BackdropVideo({ video, active, playing, audible, ready, onReady, onEnded, onError }) {
  const ref = useRef(null);

  // Va en un layout effect para que el play quede dentro del clic: si no, algunos celulares bloquean el sonido.
  useLayoutEffect(() => {
    const element = ref.current;
    element.muted = !audible;
    if (!playing) { element.pause(); return; }
    element.play().catch(error => {
      if (error.name !== 'NotAllowedError') return;
      element.muted = true;
      element.play().catch(() => {});
    });
  }, [audible, playing]);

  // Si el punto elegido no carga, sigue desde el principio, que es lo primero que baja.
  useEffect(() => {
    if (ready || !playing) return undefined;
    const timer = window.setTimeout(() => { if (ref.current.currentTime > 0) ref.current.currentTime = 0; }, SEEK_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [playing, ready]);

  return <video ref={ref} src={video.url} playsInline disablePictureInPicture preload={active ? 'auto' : 'metadata'} aria-hidden="true" tabIndex={-1} onLoadedMetadata={event => { event.currentTarget.currentTime = randomStart(event.currentTarget.duration); }} onPlaying={onReady} onEnded={onEnded} onError={onError} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}/>;
}

// Fondo de las secciones de inscripción. Va como hijo directo de la <section>, que define la zona de hover del sonido.
export default function RegistrationBackdrop({ backgrounds = emptyRegistrationBackgrounds, showControls = false }) {
  const { photos, videos } = backgrounds;
  const rootRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [otherAudio, setOtherAudio] = useState(false);
  const [videoIndex, setVideoIndex] = useState(null);
  const [round, setRound] = useState(0);
  const [active, setActive] = useState(false);
  const [canPreload, setCanPreload] = useState(() => !navigator.connection?.saveData);
  const [usesMouse, setUsesMouse] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const video = videoIndex === null ? null : videos[videoIndex];
  // Sin mouse no hay hover: en el celular el sonido acompaña al play.
  const audible = active && Boolean(video?.sound) && visible && !otherAudio && (hovering || !usesMouse);

  // Cada vuelta monta un reproductor nuevo, con otro video y otro punto de arranque.
  const loadVideo = (index, play) => {
    setVideoReady(false);
    setVideoIndex(index);
    setActive(play);
    setRound(current => current + 1);
  };
  const stopVideo = () => loadVideo(null, false);
  const handleEnded = () => {
    const next = randomVideoIndex(videos, videoIndex);
    loadVideo(next, next !== null);
  };
  const handleError = () => {
    if (active) setFailed(true);
    setCanPreload(false);
    stopVideo();
  };
  const toggleVideo = event => {
    setFailed(false);
    if (active) { stopVideo(); return; }
    const mouse = event.nativeEvent.pointerType === 'mouse';
    setUsesMouse(mouse);
    setHovering(mouse);
    if (video) setActive(true);
    else loadVideo(randomVideoIndex(videos), true);
  };

  // Deja elegido el video y cargado el punto de arranque, para que el play responda enseguida.
  useEffect(() => {
    if (visible && canPreload && videoIndex === null && videos.length) setVideoIndex(randomVideoIndex(videos));
  }, [canPreload, videoIndex, videos, visible]);

  useEffect(() => {
    const section = rootRef.current.closest('section');
    let onScreen = false;
    const updateVisible = () => setVisible(onScreen && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; updateVisible(); });
    const enter = event => { if (event.pointerType === 'mouse') setHovering(true); };
    const leave = () => setHovering(false);
    observer.observe(section);
    document.addEventListener('visibilitychange', updateVisible);
    section.addEventListener('pointerenter', enter);
    section.addEventListener('pointermove', enter);
    section.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', updateVisible);
      section.removeEventListener('pointerenter', enter);
      section.removeEventListener('pointermove', enter);
      section.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
    };
  }, []);

  // Si está sonando la radio de CADPO, el video queda en silencio.
  useEffect(() => {
    const update = () => setOtherAudio(isOtherAudioPlaying());
    const events = ['play', 'pause', 'ended', 'volumechange'];
    update();
    events.forEach(name => document.addEventListener(name, update, true));
    return () => events.forEach(name => document.removeEventListener(name, update, true));
  }, []);

  return (
    <>
      <span ref={rootRef} hidden/>
      {photos.length ? <PhotoSlides key={photos.join('|')} photos={photos} paused={!visible || videoReady} showControls={showControls && !active}/> : null}
      {video ? <BackdropVideo key={`${round}-${video.url}`} video={video} active={active} playing={visible && active} audible={audible} ready={videoReady} onReady={() => setVideoReady(true)} onEnded={handleEnded} onError={handleError}/> : null}
      {videos.length ? (
        <div className={`absolute right-3 top-3 z-20 flex items-center gap-2 ${showControls ? '' : 'sm:right-[14%] sm:top-32 2xl:top-64'}`}>
          {failed ? <span className="bg-black/75 px-2 py-1 text-[10px] font-semibold text-gray-200" role="status">No se pudo cargar el video</span> : null}
          {active || failed ? null : (
            <button type="button" onClick={toggleVideo} tabIndex={-1} aria-hidden="true" className={`video-teaser whitespace-nowrap ${showControls ? '' : 'sm:absolute sm:left-1/2 sm:top-full sm:mt-4 sm:-translate-x-1/2'}`}>
              <span className={`video-teaser-label font-anton text-sm ${showControls ? '' : 'sm:text-xl'}`}>¡Mirá lo que se viene!</span>
            </button>
          )}
          <button type="button" onClick={toggleVideo} aria-label={active ? 'Detener el video' : 'Ver el video del campeonato'} title={active ? 'Detener el video' : 'Ver el video'} className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/80 bg-black/50 text-white opacity-85 shadow-[0_4px_20px_rgba(0,0,0,0.6)] backdrop-blur-sm transition hover:scale-110 hover:opacity-100 focus-visible:opacity-100 ${showControls ? '' : 'sm:h-16 sm:w-16'}`}>
            {active ? null : <><span className="video-teaser-ring"/><span className="video-teaser-ring video-teaser-ring-late"/></>}
            {active ? <StopIcon className="h-2/5 w-2/5"/> : <PlayIcon className="ml-[6%] h-1/2 w-1/2"/>}
            {active && !videoReady ? <span className="absolute -inset-1 animate-spin rounded-full border-2 border-transparent border-t-white"/> : null}
          </button>
        </div>
      ) : null}
    </>
  );
}
