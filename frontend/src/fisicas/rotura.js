// Vida del motor: arranca en 1000 y se rompe en 0 (así la informa el juego).
// Por encima del umbral pierde RPM_DAMAGE_K por segundo por cada RPM de más, y lo mismo con la presión del turbo.
import { iniNumber } from './datos';

export const LIFE = 1000;

export function damageOf(files, engine) {
  const get = (key, fallback) => iniNumber(files['engine.ini'], 'DAMAGE', key, fallback);
  const [rpm, k, boost, turboK] = [get('RPM_THRESHOLD'), get('RPM_DAMAGE_K', 0), get('TURBO_BOOST_THRESHOLD'), get('TURBO_DAMAGE_K', 0)];
  let maxBoost = 0;
  for (let at = 0; at <= engine.limiter; at += 50) maxBoost = Math.max(maxBoost, engine.boost(at));
  const on = rpm > 0 && k > 0;
  return {
    rpm, k, on, boost, turboK, maxBoost,
    seconds: at => (!on || at <= rpm ? Infinity : LIFE / (k * (at - rpm))),
    breaksAt: seconds => (on ? rpm + LIFE / (k * seconds) : Infinity),
    turboSeconds: Number.isFinite(boost) && turboK > 0 && maxBoost > boost ? LIFE / (turboK * (maxBoost - boost)) : Infinity,
  };
}
