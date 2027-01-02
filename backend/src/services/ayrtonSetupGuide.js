// Lo que Ayrton sabe del Taller de puesta a punto: los mismos textos de la guía de la web.
// setupGuide.json se genera desde el frontend con `npm run guia:ayrton`.
const setupTopics = require('../data/setupGuide.json');

const GUIDE_URL = 'https://cadpotorneos.com/puesta-a-punto';
const MAX_TOPICS = 3;

const topicPatterns = {
  comba: /\b(comba|camber|caida de (?:la |las )?(?:rueda|ruedas|goma|gomas))\b/,
  convergencia: /\b(convergencia|divergencia|toe)\b/,
  avance: /\b(caster|(?:el|mas|menos|agregar|sacar|angulo de) avance(?! (?:del?|de la) (?:campeonato|proyecto|torneo|temporada|web|pagina)))\b/,
  'presion-de-gomas': /\b(presion(?:es)? (?:de|en) (?:las? |los? )?(?:gomas?|neumaticos?|cubiertas?|ruedas?)|gomas?|neumaticos?|cubiertas?|psi)\b/,
  'temperatura-de-gomas': /\b(temperaturas? .{0,30}(?:gomas?|neumaticos?|cubiertas?|ruedas?)|(?:gomas?|neumaticos?|cubiertas?) .{0,30}(?:calient\w*|recalient\w*|temperaturas?|frias?)|(?:calient\w*|recalient\w*|enfri\w*) .{0,20}(?:gomas?|neumaticos?|cubiertas?))\b/,
  altura: /\b((?:la|mas|menos) altura(?! del? (?:campeonato|ano|temporada))|altura del? (?:auto|piso|mod|coche)|rake|despeje)\b/,
  resortes: /\b(resortes?|muelles?|espirales?)\b/,
  'barras-estabilizadoras': /\b(barras? estabilizadoras?|barras? antivuelco|barras? (?:de adelante|de atras|delantera|trasera)|estabilizadoras?)\b/,
  amortiguadores: /\b(amortiguador(?:es)?|amortiguacion|bump|rebound|rebote)\b/,
  'distribucion-de-freno': /\b((?:distribucion|reparto|balance|bias) (?:y presion )?(?:de|del|de los) (?:frenos?|frenado|frenada)|brake bias)\b/,
  'presion-de-freno': /\b(presion (?:y (?:distribucion|reparto) )?(?:de|del|de los|en el) (?:frenos?|pedal|frenado|frenada))\b/,
  diferencial: /\b((?<!relacion(?:es)? (?:del?|en el) )diferencial|autoblocante|precarga)\b/,
  'relacion-diferencial': /\b(relacion(?:es)? (?:final(?:es)?|(?:del?|en el) diferencial|larga|corta|largas|cortas)|final de caja)\b/,
  'relaciones-de-caja': /\b(relacion(?:es)? (?:de|de la) (?:caja|cambios?|marchas?)|relacion(?:es)? (?:larga|corta|largas|cortas)|(?:primera|segunda|tercera|cuarta|quinta|sexta) (?:mas )?(?:larga|corta))\b/,
  'carga-aerodinamica': /\b(aleron(?:es)?|carga aerodinamica|aerodinamica)\b/,
};

// Preguntas por lo que hace el auto, sin nombrar ningún ajuste.
const symptomPattern = /\b(subvir\w*|sobrevir\w*|sobregir\w*|subgir\w*|se (?:me )?(?:va|cruza|abre|mueve) (?:de |la |el )?(?:cola|trompa|atras|adelante|auto)|(?:cola|trompa) (?:se (?:me )?)?(?:va|abre|mueve|cruza|suelta)|(?:bloque\w+|clav\w+) (?:las? |los? )?(?:ruedas?|gomas?|frenos?)|no (?:me )?(?:dobla|gira|frena|tracciona)|(?:me )?patina\w*|derrap\w+|hago trompos?|larg\w+ de cola|rebota|salta en los pianos)\b/;
const generalPattern = /\b(setups?|puesta a punto|suspension|reglaje\w*|frenos?|ajustes? (?:liberados?|del auto|del mod)|(?:que|cuales) (?:ajustes?|cosas) .{0,30}(?:tocar|cambiar|modificar|mover|libres?)|(?:puedo|se puede|dejan?) (?:tocar|modificar|regular)|taller)\b/;
const otherSubjectPattern = /\b(quien|quienes|campeonatos?|fechas?|pilotos?|puntos|tabla|inscri\w+|resultados?|gano|precio|cuesta|sale|servidor|circuito|descarg\w+)\b/;

const fold = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

// Los síntomas de la guía que más se parecen a lo que cuenta el piloto. Darle todos al modelo hacía que mezclara consejos.
const symptomSigns = [
  { asks: /\bcola\b|sobrevir|sobregir|cruza|derrap|trompo/, guide: /\bcola\b|cruza/, weight: 4 },
  { asks: /trompa|subvir|subgir|no (me )?(dobla|gira|entra)|sigue derecho|se (me )?abre/, guide: /trompa|dobl|sigue derecho|se abre|meterse en la curva|entrar en la curva/, weight: 4 },
  { asks: /bloque|clav/, guide: /bloque/, weight: 4 },
  { asks: /patina|traccion/, guide: /patina/, weight: 4 },
  { asks: /rebota|salta|piano|pozo|bache/, guide: /rebota|salta|piano|pozo/, weight: 4 },
  { asks: /aceler|salida|salir/, guide: /aceler|salida/, weight: 3 },
  { asks: /fren/, guide: /fren/, weight: 3 },
  { asks: /suelto|soltar|soltando/, guide: /solt/, weight: 3 },
  { asks: /rapid/, guide: /rapid/, weight: 3 },
  { asks: /mitad|medio|plena|lenta/, guide: /mitad|plena/, weight: 2 },
];

const matchSymptoms = question => {
  const text = fold(question);
  const signs = symptomSigns.filter(sign => sign.asks.test(text));
  const scored = setupTopics.flatMap(topic => topic.sintomas.map(item => {
    const felt = fold(item.siente);
    // Si el síntoma pasa en otro momento que el que cuenta el piloto, no sirve.
    const otherMoment = !/rapid/.test(text) && /rapid/.test(felt)
      || /aceler|salida/.test(text) && !/fren/.test(text) && /fren|solt/.test(felt) && !/aceler|salida/.test(felt)
      || /fren/.test(text) && !/aceler|salida/.test(text) && /aceler|salida/.test(felt) && !/fren/.test(felt);
    const score = otherMoment ? 0 : signs.reduce((total, sign) => total + (sign.guide.test(felt) ? sign.weight : 0), 0);
    return { ...item, ajuste: topic.titulo, score };
  }));
  return scored.filter(item => item.score >= 4).sort((a, b) => b.score - a.score).slice(0, 5);
};

const readQuestion = question => {
  const text = fold(question);
  const topics = setupTopics.filter(topic => topicPatterns[topic.id]?.test(text));
  const symptom = symptomPattern.test(text);
  return topics.length || symptom || generalPattern.test(text) ? { topics: topics.slice(0, MAX_TOPICS), symptoms: symptom ? matchSymptoms(question) : [] } : null;
};

// Qué parte de la guía corresponde a la pregunta; null si no es de puesta a punto.
// "¿Y si la bajo mucho?" sigue hablando de lo último que se preguntó.
const matchSetupGuide = (question, history) => {
  const direct = readQuestion(question);
  if (direct) return direct;
  const text = fold(question);
  if (!/^(y|pero|entonces|o|si|como|cuanto|por que|para que)\b/.test(text) || text.length > 120 || otherSubjectPattern.test(text)) return null;
  const previous = (Array.isArray(history) ? history : []).filter(message => message?.role === 'user').at(-1);
  return previous ? readQuestion(previous.content) : null;
};

const describeSymptoms = topic => topic.sintomas.map(({ siente, cambio }) => `- ${siente}: ${cambio}`).join('\n');

const describeTopic = topic => [
  `## ${topic.titulo}`,
  topic.resumen,
  ...topic.secciones.map(section => `${section.titulo}: ${section.parrafos.join(' ')}`),
  `Cómo ajustarlo en pista: ${topic.pasos.map((step, index) => `${index + 1}) ${step}`).join(' ')}`,
  `Qué se siente y qué tocar:\n${describeSymptoms(topic)}`,
  topic.nota ? `Nota: ${topic.nota}` : '',
].filter(Boolean).join('\n');

// Los ajustes que casi todos los campeonatos dejan tocar; para el resto se avisa.
const usuallyReleased = ['presion-de-freno', 'distribucion-de-freno', 'relacion-diferencial', 'relaciones-de-caja'];
const releaseNotice = 'Al final de la respuesta aclará: "Solo lo podés tocar si tu campeonato lo libera."';

const describeSetupGuide = ({ topics, symptoms }) => {
  if (topics.length) return [...topics.map(describeTopic), topics.every(topic => usuallyReleased.includes(topic.id)) ? '' : releaseNotice].filter(Boolean).join('\n\n');
  if (symptoms.length) {
    return [
      'Lo que cuenta el piloto coincide con estos síntomas. Elegí los que correspondan, empezando por el primero, y decí el cambio tal como está escrito, sin darlo vuelta:',
      ...symptoms.map(({ ajuste, siente, cambio }) => `- ${ajuste}. ${siente}: ${cambio}`),
      'Si el cambio que das no es de presión de freno, distribución de freno, relación del diferencial ni relaciones de caja, aclará al final: "Solo lo podés tocar si tu campeonato lo libera."',
    ].join('\n');
  }
  return setupTopics.map(topic => `- ${topic.titulo}: ${topic.resumen}`).join('\n');
};

// Invitación al Taller. La agrega el servidor para que el enlace salga siempre y bien escrito;
// si ya se dio en la conversación, no se repite.
const inviteToGuide = ({ topics }, history) => {
  const url = topics.length === 1 ? `${GUIDE_URL}#${topics[0].id}` : GUIDE_URL;
  const alreadyGiven = (Array.isArray(history) ? history : [])
    .some(message => message?.role === 'assistant' && String(message?.content || '').trim().endsWith(url));
  return alreadyGiven ? '' : `En el Taller de puesta a punto tenés una guía más detallada: ${url}`;
};

module.exports = { matchSetupGuide, describeSetupGuide, inviteToGuide };
