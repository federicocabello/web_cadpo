import './WorkshopShutter.css';

// Taller cerrado: la persiana de metal baja sobre el box y queda el cartel pintado en las chapas.
export default function WorkshopShutter() {
  return (
    <section className="shutter-front" aria-labelledby="taller-cerrado">
      <div className="shutter-box" aria-hidden="true" />
      <div className="shutter-opening">
        <picture aria-hidden="true">
          <source media="(max-width: 1023px)" srcSet="/taller3d/inicio-celular.webp" />
          <img src="/taller3d/inicio.webp" alt="" className="shutter-room" />
        </picture>
        <div className="shutter-curtain">
          <h1 id="taller-cerrado" className="shutter-title">El taller <span>está</span> <span>cerrado</span></h1>
          <div className="shutter-slats" aria-hidden="true" />
          <p className="shutter-sign">La puesta a punto no está habilitada en este momento. Cuando la abramos vas a ver el botón Taller en el menú.</p>
          <div className="shutter-bar" aria-hidden="true"><span className="shutter-handle" /><span className="shutter-lock" /><span className="shutter-handle" /></div>
        </div>
      </div>
      <div className="shutter-floor" aria-hidden="true" />
    </section>
  );
}
