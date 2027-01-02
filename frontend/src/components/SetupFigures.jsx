// Dibujos propios de la guía de puesta a punto. Los valores son de ejemplo: muestran el concepto, no un setup.
const RED = '#ff4d5a';
const GREEN = '#34d399';
const VIOLET = '#e879f9';
const MUTED = '#9ca3af';

export function Figure({ children, caption }) {
  return (
    <figure className="border border-racing-border bg-[#0d0d10]">
      <div className="p-4 sm:p-6">{children}</div>
      {caption ? <figcaption className="border-t border-racing-border px-4 py-3 text-sm leading-relaxed text-gray-400 sm:px-6">{caption}</figcaption> : null}
    </figure>
  );
}

// Fuerza de frenado según el pedal: sube hasta el límite del neumático y cae cuando la rueda se bloquea.
export function GripCurve() {
  return (
    <svg viewBox="0 0 420 270" role="img" aria-label="La fuerza de frenado crece con el pedal hasta el límite de agarre y baja cuando la rueda se bloquea" className="mx-auto block w-full max-w-2xl">
      <rect x="272" y="30" width="128" height="190" fill={RED} opacity="0.12" />
      <path d="M40 30V220H400" fill="none" stroke="#3f3f46" strokeWidth="2" />
      <path d="M40 220C95 200 185 66 272 62" fill="none" stroke={GREEN} strokeWidth="5" strokeLinecap="round" />
      <path d="M272 62C312 62 330 112 396 124" fill="none" stroke={RED} strokeWidth="5" strokeLinecap="round" />
      <path d="M272 62V220" stroke="#fff" strokeOpacity="0.35" strokeDasharray="5 6" strokeWidth="2" />
      <circle cx="272" cy="62" r="8" fill="#fff" stroke="#0d0d10" strokeWidth="3" />
      <g fontFamily="Inter, sans-serif" fontSize="15" fontWeight="600">
        <text x="260" y="44" textAnchor="end" fill="#fff">Límite: frena al máximo</text>
        <text x="170" y="185" textAnchor="middle" fill={GREEN}>La rueda gira</text>
        <text x="336" y="170" textAnchor="middle" fill="#ff8a93">Bloqueada</text>
        <text x="220" y="250" textAnchor="middle" fill={MUTED}>Cuánto pisás el pedal</text>
        <text transform="translate(24 125) rotate(-90)" textAnchor="middle" fill={MUTED}>Fuerza de frenado</text>
      </g>
    </svg>
  );
}

// En qué parte del recorrido del pedal bloquea según la presión: mismo auto, misma frenada.
const LOCK_AT_FULL_PRESSURE = 60;
export function PedalTravel() {
  return (
    <div className="space-y-5">
      {[100, 80, 65].map(pressure => {
        const lock = Math.round((LOCK_AT_FULL_PRESSURE * 100) / pressure);
        return (
          <div key={pressure}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
              <strong className="font-racing text-lg text-white">Presión {pressure}%</strong>
              <span className="text-gray-300">Bloquea al {lock}% del pedal</span>
            </div>
            <div className="flex h-8 overflow-hidden" aria-hidden="true">
              <span className="bg-emerald-400" style={{ width: `${lock}%` }} />
              <span className="border-l-4 border-white bg-[repeating-linear-gradient(45deg,#ff4d5a_0_8px,#a3202c_8px_16px)]" style={{ width: `${100 - lock}%` }} />
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-300">
        <span className="inline-flex items-center gap-2"><i className="h-3 w-3 bg-emerald-400" />Recorrido que podés usar</span>
        <span className="inline-flex items-center gap-2"><i className="h-3 w-3 bg-racing-accent" />Rueda bloqueada</span>
      </div>
    </div>
  );
}

function SideCar() {
  return (
    <g>
      <path d="M62 128C62 108 78 102 112 99L150 72C160 66 172 64 190 64H232C250 64 260 68 272 78L298 98C332 101 352 108 358 122L360 142H62Z" fill="#2b2b33" stroke="#71717a" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M128 99 158 77C164 73 172 72 184 72H200V99ZM210 72H232C244 72 252 75 260 82L280 99H210Z" fill="#0d0d10" stroke="#71717a" strokeWidth="1.5" />
      <path d="M56 100H84M62 100V112" stroke="#71717a" strokeWidth="5" strokeLinecap="round" />
      {[112, 304].map(x => <g key={x}><circle cx={x} cy="142" r="24" fill="#09090b" stroke="#a1a1aa" strokeWidth="4" /><circle cx={x} cy="142" r="11" fill="none" stroke="#71717a" strokeWidth="3" /></g>)}
    </g>
  );
}

// Carga sobre cada eje, quieto y frenando. La flecha es proporcional al porcentaje.
export function WeightTransfer() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[{ title: 'A velocidad constante', rear: 48, front: 52 }, { title: 'Frenando fuerte', rear: 34, front: 66, braking: true }].map(({ title, rear, front, braking }) => (
        <div key={title}>
          <h4 className="text-center font-racing text-lg font-bold text-white">{title}</h4>
          <svg viewBox="0 0 420 265" role="img" aria-label={`${title}: ${front}% de la carga adelante y ${rear}% atrás`} className="mx-auto block w-full max-w-md">
            {braking ? <g><path d="M165 38H262" stroke={VIOLET} strokeWidth="6" strokeLinecap="round" /><path d="M256 24 282 38 256 52Z" fill={VIOLET} /></g> : null}
            <g transform={braking ? 'rotate(2 304 166)' : undefined}><SideCar /></g>
            <path d="M20 168H400" stroke="#52525b" strokeWidth="2" />
            {[[112, rear], [304, front]].map(([x, load]) => (
              <g key={x}>
                <path d={`M${x - load * 0.35} 178H${x + load * 0.35}V${182 + load * 0.45}H${x + load * 0.6}L${x} ${194 + load * 0.45 + 12}L${x - load * 0.6} ${182 + load * 0.45}H${x - load * 0.35}Z`} fill={VIOLET} opacity={x === 304 ? 1 : 0.55} />
                <text x={x} y="258" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="700" fontFamily="Inter, sans-serif">{load}%</text>
              </g>
            ))}
          </svg>
          <div className="mx-auto grid max-w-md grid-cols-2 text-center text-sm text-gray-400"><span className="pr-2">Eje trasero</span><span className="pl-8">Eje delantero</span></div>
        </div>
      ))}
    </div>
  );
}

function TopCar({ lockedFront, lockedRear }) {
  const wheel = (x, y, locked) => <rect x={x} y={y} width="13" height="30" rx="3" fill={locked ? RED : '#09090b'} stroke={locked ? '#ffb3b9' : '#a1a1aa'} strokeWidth="2" />;
  return (
    <g>
      {wheel(-34, -47, lockedFront)}{wheel(21, -47, lockedFront)}{wheel(-34, 24, lockedRear)}{wheel(21, 24, lockedRear)}
      <path d="M-22-62C-14-70 14-70 22-62L26-30V48C26 58 20 62 12 62H-12C-20 62-26 58-26 48V-30Z" fill="#33333d" stroke="#a1a1aa" strokeWidth="2" />
      <path d="M-20-22C-10-29 10-29 20-22L16-6H-16ZM-15 32H15L19 44H-19Z" fill="#0d0d10" />
      <path d="M-28 62H28" stroke="#a1a1aa" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

const BIAS_CASES = [
  { id: 'front', title: 'Muy adelante', front: 78, text: 'Bloquean las de adelante. El volante deja de responder y el auto sigue derecho.', tone: 'text-red-300', skids: 'front' },
  { id: 'ok', title: 'Bien repartido', front: 68, text: 'Los dos ejes llegan casi juntos al límite, el delantero apenas antes. Frena corto y dobla.', tone: 'text-emerald-300' },
  { id: 'rear', title: 'Muy atrás', front: 50, text: 'Bloquean las de atrás. La cola se quiere adelantar y el auto se cruza.', tone: 'text-red-300', skids: 'rear' },
];

// Las tres posiciones de la rueda delantera derecha, mirando el auto de frente.
export function CamberCases() {
  const cases = [
    { title: 'Negativa', angle: 9, tone: 'text-emerald-300', text: 'Arriba hacia adentro. Es la que se usa en circuito.' },
    { title: 'Cero', angle: 0, tone: 'text-white', text: 'Rueda derecha. Apoya pareja en la recta, pero no en la curva.' },
    { title: 'Positiva', angle: -9, tone: 'text-red-300', text: 'Arriba hacia afuera. En la curva apoya solo el borde de afuera.' },
  ];
  return (
    <div className="grid gap-6 sm:grid-cols-3">
      {cases.map(({ title, angle, tone, text }) => (
        <div key={title}>
          <h4 className={`font-racing text-xl font-bold ${tone}`}>{title}</h4>
          <svg viewBox="0 0 220 190" role="img" aria-label={`Comba ${title.toLowerCase()}: ${text}`} className="mt-2 block w-full bg-[#17171b]">
            <path d="M220 58H150Q132 60 132 76V92H220Z" fill="#2b2b33" stroke="#71717a" strokeWidth="2" />
            <path d="M88 20V166" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="6 6" />
            <g transform={`rotate(${angle} 88 166)`}><path d="M88 100H165" stroke="#a1a1aa" strokeWidth="6" /><rect x="64" y="44" width="48" height="122" rx="10" fill="#09090b" stroke="#a1a1aa" strokeWidth="3" /><path d="M76 46V164M88 46V164M100 46V164" stroke="#3f3f46" strokeWidth="2" /></g>
            <path d="M0 169H220" stroke="#71717a" strokeWidth="5" />
          </svg>
          <p className="mt-3 text-base leading-relaxed text-gray-300">{text}</p>
        </div>
      ))}
    </div>
  );
}

// La banda de la goma en tres partes, con la que trabaja de más en rojo.
const TEMPERATURE_CASES = [
  { title: 'Bien', temps: [78, 81, 85], hot: [], text: 'Adentro apenas más caliente que afuera.' },
  { title: 'Falta comba negativa', temps: [94, 86, 79], hot: [0], text: 'Apoya de más el borde de afuera.' },
  { title: 'Sobra comba negativa', temps: [73, 82, 94], hot: [2], text: 'Apoya de más el borde de adentro.' },
  { title: 'Falta presión', temps: [91, 80, 93], hot: [0, 2], text: 'Apoyan los bordes y el centro casi no trabaja.' },
  { title: 'Sobra presión', temps: [78, 92, 81], hot: [1], text: 'Apoya el centro y los bordes casi no trabajan.' },
];
const ZONES = ['Afuera', 'Centro', 'Adentro'];
export function TyreTemperatures() {
  return (
    <ul className="divide-y divide-white/10">
      {TEMPERATURE_CASES.map(({ title, temps, hot, text }) => (
        <li key={title} className="grid items-center gap-x-6 gap-y-3 py-5 first:pt-0 last:pb-0 sm:grid-cols-[228px_minmax(0,1fr)]">
          <svg viewBox="0 0 228 92" role="img" aria-label={ZONES.map((zone, index) => `${zone}: ${temps[index]} °C`).join(', ')} className="block w-full max-w-[228px]">
            <rect x="1.5" y="1.5" width="225" height="62" rx="12" fill="#09090b" stroke="#a1a1aa" strokeWidth="3" />
            {temps.map((temp, index) => {
              const isHot = hot.includes(index);
              const x = 9 + index * 71;
              return (
                <g key={ZONES[index]} fontFamily="Inter, sans-serif" textAnchor="middle">
                  <rect x={x} y="9" width="68" height="47" rx="4" fill={isHot ? RED : hot.length ? '#3f3f46' : GREEN} />
                  <text x={x + 34} y="39" fontSize="18" fontWeight="700" fill={isHot || !hot.length ? '#09090b' : '#fff'}>{temp} °C</text>
                  <text x={x + 34} y="85" fontSize="14" fontWeight="600" fill={MUTED}>{ZONES[index]}</text>
                </g>
              );
            })}
          </svg>
          <div>
            <h4 className={`font-racing text-xl font-bold ${hot.length ? 'text-white' : 'text-emerald-300'}`}>{title}</h4>
            <p className="mt-1 text-base leading-relaxed text-gray-300">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Qué hace el auto en la entrada a la curva con tres repartos distintos.
export function BiasCases() {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {BIAS_CASES.map(({ id, title, front, text, tone, skids }) => (
        <div key={id}>
          <h4 className={`font-racing text-xl font-bold ${tone}`}>{title}</h4>
          <svg viewBox="0 0 220 250" role="img" aria-label={`${title}: ${text}`} className="mt-2 block w-full bg-[#17171b]">
            {/* Trazada ideal, hacia la derecha */}
            <path d="M88 250V150C88 84 124 48 220 44" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="3" strokeDasharray="8 8" />
            {id === 'front' ? <g><path d="M61 250V128M115 250V128" stroke="#000" strokeWidth="9" /><path d="M88 60V24" stroke={RED} strokeWidth="5" strokeLinecap="round" /><path d="M76 28 88 8 100 28Z" fill={RED} /><g transform="translate(88 142)"><TopCar lockedFront /></g></g> : null}
            {id === 'ok' ? <g><path d="M128 84C146 66 166 57 190 53" fill="none" stroke={GREEN} strokeWidth="5" strokeLinecap="round" /><path d="M186 41 207 50 188 64Z" fill={GREEN} /><g transform="translate(96 142) rotate(12)"><TopCar /></g></g> : null}
            {id === 'rear' ? <g><path d="M64 250C62 222 54 202 45 186M112 250C110 230 104 214 92 202" fill="none" stroke="#000" strokeWidth="9" /><path d="M28 196C10 170 12 140 26 116" fill="none" stroke={RED} strokeWidth="5" strokeLinecap="round" /><path d="M14 118 34 98 38 126Z" fill={RED} /><g transform="translate(98 142) rotate(38)"><TopCar lockedRear /></g></g> : null}
          </svg>
          <div className="mt-3 flex h-7 text-sm font-bold" aria-hidden="true">
            <span className="flex items-center bg-fuchsia-400 px-2 text-black" style={{ width: `${front}%` }}>{front} del.</span>
            <span className="flex items-center justify-end whitespace-nowrap bg-zinc-600 px-1.5 text-white" style={{ width: `${100 - front}%` }}>{100 - front}</span>
          </div>
          <p className="mt-3 text-base leading-relaxed text-gray-300">{text}</p>
          {skids ? <p className="mt-1 text-sm text-gray-500">En rojo, las ruedas bloqueadas.</p> : null}
        </div>
      ))}
    </div>
  );
}
