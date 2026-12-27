// Barras con los valores reales del auto, para lo que el campeonato deja modificar.
import { Slider } from './panels';

const End = ({ limit, text }) => <>{limit ? <strong className="block font-racing text-lg leading-tight tabular-nums text-white">{limit}</strong> : null}{text}</>;

// moved: { id: paso } con las barras que ya se tocaron; las demás van como viene el auto.
export default function RealSliders({ sliders, moved, onMove }) {
  return sliders.map(({ id, label, missing, last, start, low, high, limits, text }) => {
    if (missing) return <p key={label} className="text-sm leading-snug text-yellow-200"><strong className="block text-base text-white">{label}</strong>{missing}</p>;
    const index = moved[id] ?? start;
    return <Slider key={id} label={label} value={index} display={text(index)} min={0} max={last} step={1} low={<End limit={limits?.[0]} text={low} />} high={<End limit={limits?.[1]} text={high} />} onChange={value => onMove(id, value)} />;
  });
}
