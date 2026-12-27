// Nombre, unidad y explicación de cada parámetro. Lo que un archivo traiga y no esté acá se muestra igual, con su nombre original.
// Campo: [clave, nombre, unidad, explicación, opciones]. Las secciones con dos ejes se muestran en dos columnas.
const YES_NO = [['1', 'Sí'], ['0', 'No']];

const TYRE = [
  ['RADIUS', 'Radio de la goma', 'm', 'Cambia también la velocidad de cada marcha si es la rueda que tracciona.'],
  ['RIM_RADIUS', 'Radio de la llanta', 'm', 'Tiene que ser menor que el de la goma.'],
  ['WIDTH', 'Ancho', 'm'],
  ['DY_REF', 'Agarre en curva', '', 'Más alto, más agarre de costado.'],
  ['DX_REF', 'Agarre al frenar y acelerar', '', 'Más alto, tracciona y frena mejor.'],
  ['DY0', 'Agarre en curva (goma vieja)', ''], ['DY1', 'Pérdida de agarre en curva con la carga', ''],
  ['DX0', 'Agarre al frenar y acelerar (goma vieja)', ''], ['DX1', 'Pérdida al frenar y acelerar con la carga', ''],
  ['FZ0', 'Carga de referencia', 'N', 'Peso por rueda con el que se mide el agarre.'],
  ['LS_EXPY', 'Efecto de la carga en curva', '', 'Más cerca de 1, la goma pierde menos agarre cuando la cargan.'],
  ['LS_EXPX', 'Efecto de la carga al frenar y acelerar', ''],
  ['FRICTION_LIMIT_ANGLE', 'Ángulo de mayor agarre', '°', 'Cuánto desliza la goma antes de llegar a su límite. Más bajo, reacciona más rápido.'],
  ['FALLOFF_LEVEL', 'Agarre pasado el límite', '', 'Más alto, el auto avisa y se deja corregir. Más bajo, se va de golpe.'],
  ['FALLOFF_SPEED', 'Rapidez con la que pierde agarre', ''],
  ['PRESSURE_STATIC', 'Presión en frío', 'psi'], ['PRESSURE_IDEAL', 'Presión ideal en caliente', 'psi', 'Lejos de este valor la goma pierde agarre.'],
  ['PRESSURE_D_GAIN', 'Agarre que pierde por presión', ''],
  ['RATE', 'Dureza de la goma', 'N/m'], ['DAMP', 'Amortiguación de la goma', 'N·s/m'],
  ['SPEED_SENSITIVITY', 'Pérdida de agarre con la velocidad', ''], ['RELAXATION_LENGTH', 'Demora en apoyarse', 'm', 'Más bajo, responde antes al volante.'],
  ['ANGULAR_INERTIA', 'Inercia de la rueda', 'kg·m²'], ['FLEX_GAIN', 'Flexión con la carga', ''],
  ['CAMBER_GAIN', 'Empuje por comba', ''], ['DCAMBER_0', 'Agarre por comba', ''], ['DCAMBER_1', 'Pérdida por exceso de comba', ''],
  ['ROLLING_RESISTANCE_0', 'Resistencia al rodar', ''], ['ROLLING_RESISTANCE_1', 'Resistencia al rodar con la velocidad', ''],
  ['BRAKE_DX_MOD', 'Agarre extra al frenar', ''], ['XMU', 'Efecto combinado', ''], ['CX_MULT', 'Rigidez al frenar y acelerar', ''],
];

const AXLE = [
  ['SPRING_RATE', 'Resorte', 'N/m', 'Más duro, el auto se mueve menos y ese eje pierde algo de agarre.'],
  ['PROGRESSIVE_SPRING_RATE', 'Resorte progresivo', 'N/m²'],
  ['ROD_LENGTH', 'Altura (largo de la varilla)', 'm', 'Más largo, ese eje queda más alto.'],
  ['STATIC_CAMBER', 'Comba', '°', 'Negativa: la rueda se apoya mejor en curva.'],
  ['TOE_OUT', 'Convergencia', 'm', 'Positiva: las ruedas abren hacia adelante.'],
  ['DAMP_BUMP', 'Amortiguador, compresión lenta', 'N·s/m'], ['DAMP_REBOUND', 'Amortiguador, rebote lento', 'N·s/m'],
  ['DAMP_FAST_BUMP', 'Amortiguador, compresión rápida', 'N·s/m'], ['DAMP_FAST_REBOUND', 'Amortiguador, rebote rápido', 'N·s/m'],
  ['DAMP_FAST_BUMPTHRESHOLD', 'Desde qué velocidad es rápida la compresión', 'm/s'], ['DAMP_FAST_REBOUNDTHRESHOLD', 'Desde qué velocidad es rápido el rebote', 'm/s'],
  ['BUMP_STOP_RATE', 'Dureza de los topes', 'N/m'], ['BUMPSTOP_UP', 'Recorrido hasta el tope, hacia arriba', 'm'], ['BUMPSTOP_DN', 'Recorrido hasta el tope, hacia abajo', 'm'],
  ['PACKER_RANGE', 'Recorrido libre antes del suplemento', 'm'],
  ['TRACK', 'Trocha', 'm', 'También mueve las ruedas que se ven.'], ['HUB_MASS', 'Masa sin suspender', 'kg'],
  ['BASEY', 'Altura del centro de masa', 'm', 'Distancia entre el centro de la rueda y el centro de masa. Más negativo, el auto tiene el peso más arriba.'],
  ['RIM_OFFSET', 'Corrimiento de la llanta', 'm'],
  ['TYPE', 'Tipo de suspensión', '', 'Cambiarlo necesita también los puntos de anclaje de ese tipo.'],
];

const both = (fields, title, front = 'FRONT', rear = 'REAR') => ({ title, axles: [front, rear], fields });

export const GROUPS = {
  suspension: [
    { file: 'suspensions.ini', ...both(AXLE, 'Resortes, amortiguadores y alineación') },
    { file: 'suspensions.ini', title: 'Barras estabilizadoras', section: 'ARB', fields: [['FRONT', 'Barra de adelante', 'N/m', 'Más dura, el auto tiende a irse de trompa.'], ['REAR', 'Barra de atrás', 'N/m', 'Más dura, el auto tiende a irse de cola.']] },
    { file: 'suspensions.ini', title: 'Medidas', section: 'BASIC', fields: [['WHEELBASE', 'Distancia entre ejes', 'm', 'También mueve las ruedas que se ven.'], ['CG_LOCATION', 'Peso adelante', '', '0.53 es el 53 % del peso adelante. Mueve las ruedas respecto de la carrocería: con cambios grandes quedan corridas.']] },
  ],
  frenos: [
    { file: 'brakes.ini', title: 'Frenos', section: 'DATA', fields: [
      ['MAX_TORQUE', 'Fuerza máxima de freno', 'Nm'], ['FRONT_SHARE', 'Reparto adelante', '', '0.65 es el 65 % adelante.'], ['HANDBRAKE_TORQUE', 'Freno de mano', 'Nm'],
      ['COCKPIT_ADJUSTABLE', 'Se cambia desde el auto', '', '', YES_NO], ['ADJUST_STEP', 'Paso del reparto', ''],
    ] },
    { file: 'brakes.ini', ...both([['PERF_CURVE', 'Rendimiento según temperatura', ''], ['TORQUE_K', 'Cuánto calienta', ''], ['COOL_TRANSFER', 'Cuánto enfría', ''], ['COOL_SPEED_FACTOR', 'Enfriamiento con la velocidad', '']], 'Temperatura', 'TEMPS_FRONT', 'TEMPS_REAR') },
  ],
  transmision: [
    { file: 'drivetrain.ini', title: 'Diferencial', section: 'DIFFERENTIAL', fields: [
      ['POWER', 'Bloqueo al acelerar', '', '0 es libre, 1 es bloqueado.'], ['COAST', 'Bloqueo al soltar', '', 'Más alto, el auto entra más estable y dobla menos.'], ['PRELOAD', 'Precarga', 'Nm'],
    ] },
    { file: 'drivetrain.ini', title: 'Tracción y cambios', sections: {
      TRACTION: [['TYPE', 'Tracción', '', '', [['RWD', 'Trasera'], ['FWD', 'Delantera'], ['AWD', 'Total'], ['AWD2', 'Total (AWD2)']]]],
      GEARBOX: [['CHANGE_UP_TIME', 'Tiempo para subir un cambio', 'ms'], ['CHANGE_DN_TIME', 'Tiempo para bajar un cambio', 'ms'], ['AUTO_CUTOFF_TIME', 'Corte de motor al subir', 'ms'],
        ['SUPPORTS_SHIFTER', 'Admite palanca en H', '', '', YES_NO], ['VALID_SHIFT_RPM_WINDOW', 'Margen de RPM para que entre el cambio', 'RPM'], ['CONTROLS_WINDOW_GAIN', 'Margen extra con embrague y gas', ''], ['INERTIA', 'Inercia de la caja', 'kg·m²']],
      CLUTCH: [['MAX_TORQUE', 'Torque que aguanta el embrague', 'Nm', 'Si es menor que el del motor, patina.']],
      AUTO_SHIFTER: [['UP', 'Automática: sube a', 'RPM'], ['DOWN', 'Automática: baja a', 'RPM']],
      DOWNSHIFT_PROTECTION: [['ACTIVE', 'Protección al rebajar', '', '', YES_NO], ['OVERREV', 'Pasada de vueltas permitida', 'RPM']],
      AUTOBLIP: [['ELECTRONIC', 'Punta y taco automático', '', '', YES_NO], ['LEVEL', 'Fuerza del punta y taco', '']],
    } },
  ],
  motor: [
    { file: 'engine.ini', title: 'Régimen y respuesta', section: 'ENGINE_DATA', fields: [
      ['LIMITER', 'Limitador', 'RPM'], ['MINIMUM', 'Ralentí', 'RPM'], ['INERTIA', 'Inercia del motor', 'kg·m²', 'Más baja, sube y baja de vueltas más rápido.'],
      ['LIMITER_HZ', 'Frecuencia del corte', 'Hz'], ['ALTITUDE_SENSITIVITY', 'Pérdida por altura', ''],
    ] },
    { file: 'engine.ini', title: 'Freno motor', section: 'COAST_REF', fields: [['RPM', 'Medido a', 'RPM'], ['TORQUE', 'Fuerza del freno motor', 'Nm', 'Más alto, retiene más al soltar el acelerador.'], ['NON_LINEARITY', 'Progresión', '']] },
    { file: 'engine.ini', title: 'Rotura', panel: true, section: 'DAMAGE', fields: [['RPM_THRESHOLD', 'Se daña desde', 'RPM'], ['RPM_DAMAGE_K', 'Daño por pasarse de vueltas', ''], ['TURBO_BOOST_THRESHOLD', 'Se daña desde una presión de', 'bar'], ['TURBO_DAMAGE_K', 'Daño por presión de turbo', '']] },
    { file: 'engine.ini', title: 'Turbo', pattern: /^TURBO_\d+$/, fields: [
      ['MAX_BOOST', 'Presión máxima', 'bar', 'Cada bar suma otra vez el torque de la curva.'], ['WASTEGATE', 'Tope de la válvula', 'bar', '0 es sin tope.'], ['REFERENCE_RPM', 'Llega al máximo a', 'RPM'], ['GAMMA', 'Progresión', ''],
      ['LAG_UP', 'Demora al cargar', '', 'Más cerca de 1, tarda más.'], ['LAG_DN', 'Demora al descargar', ''], ['DISPLAY_MAX_BOOST', 'Máximo del reloj', 'bar'], ['COCKPIT_ADJUSTABLE', 'Se cambia desde el auto', '', '', YES_NO],
    ] },
    { file: 'engine.ini', title: 'Empuje extra', section: 'PUSH_TO_PASS', fields: [['OVERBOOST', 'Presión extra', 'bar'], ['TIME_SECONDS', 'Dura', 's'], ['COOLDOWN_SECONDS', 'Espera entre usos', 's'], ['ACTIVATION_BASE', 'Usos', '']] },
  ],
  aero: [
    { file: 'aero.ini', pattern: /^(WING|FIN)_\d+$/, titleKey: 'NAME', fields: [
      ['ANGLE', 'Ángulo', '°'], ['CL_GAIN', 'Multiplicador de carga', '', 'Más alto, más apoyo.'], ['CD_GAIN', 'Multiplicador de arrastre', '', 'Más alto, menos velocidad en recta.'],
      ['CHORD', 'Largo', 'm'], ['SPAN', 'Ancho', 'm'], ['POSITION', 'Posición (x, y, z)', 'm', 'z positivo es hacia adelante.'], ['YAW_CL_GAIN', 'Carga que pierde de costado', ''],
      ['LUT_AOA_CL', 'Tabla de carga', ''], ['LUT_AOA_CD', 'Tabla de arrastre', ''], ['LUT_GH_CL', 'Tabla de carga por altura', ''], ['LUT_GH_CD', 'Tabla de arrastre por altura', ''],
    ] },
    { file: 'aero.ini', pattern: /^DYNAMIC_CONTROLLER_\d+$/, fields: [['WING', 'Mueve el ala', ''], ['INPUT', 'Depende de', ''], ['COMBINATOR', 'Cómo se suma', ''], ['LUT', 'Tabla', ''], ['UP_LIMIT', 'Tope de arriba', '°'], ['DOWN_LIMIT', 'Tope de abajo', '°'], ['FILTER', 'Suavizado', '']] },
    { file: 'drs.ini', pattern: /./, fields: [] },
  ],
  auto: [
    { file: 'car.ini', title: 'Peso', section: 'BASIC', fields: [['TOTALMASS', 'Peso total con piloto', 'kg', 'Sin nafta.'], ['INERTIA', 'Medidas para la inercia (ancho, alto, largo)', 'm', 'Más grandes, al auto le cuesta más girar.'], ['GRAPHICS_OFFSET', 'Posición del modelo (x, y, z)', 'm', 'Solo mueve lo que se ve.'], ['GRAPHICS_PITCH_ROTATION', 'Inclinación del modelo', '°']] },
    { file: 'car.ini', title: 'Volante', section: 'CONTROLS', fields: [['STEER_LOCK', 'Giro del volante a cada lado', '°'], ['STEER_RATIO', 'Desmultiplicación', '', 'Más baja, dirección más directa.'], ['FFMULT', 'Fuerza en el volante', ''], ['STEER_ASSIST', 'Dirección asistida', ''], ['LINEAR_STEER_ROD_RATIO', 'Recorrido de la cremallera', '']] },
    { file: 'car.ini', title: 'Nafta', sections: { FUEL: [['FUEL', 'Nafta inicial', 'l'], ['MAX_FUEL', 'Capacidad del tanque', 'l'], ['CONSUMPTION', 'Consumo', '']], FUELTANK: [['POSITION', 'Posición del tanque (x, y, z)', 'm']] } },
    { file: 'car.ini', title: 'Altura', sections: { RULES: [['MIN_HEIGHT', 'Altura mínima reglamentaria', 'm', 'Si el auto queda más bajo, el juego marca el setup como inválido.']], RIDE: [['PICKUP_FRONT_HEIGHT', 'Referencia de altura adelante', 'm'], ['PICKUP_REAR_HEIGHT', 'Referencia de altura atrás', 'm']] } },
    { file: 'car.ini', title: 'Nombre y boxes', sections: { INFO: [['SCREEN_NAME', 'Nombre del auto', ''], ['SHORT_NAME', 'Nombre corto', '']], PIT_STOP: [['TYRE_CHANGE_TIME_SEC', 'Cambio de gomas', 's'], ['FUEL_LITER_TIME_SEC', 'Carga de nafta por litro', 's'], ['BODY_REPAIR_TIME_SEC', 'Reparación de carrocería', 's'], ['ENGINE_REPAIR_TIME_SEC', 'Reparación de motor', 's'], ['SUSP_REPAIR_TIME_SEC', 'Reparación de suspensión', 's']] } },
  ],
  electronica: [
    ...[['ABS', 'ABS'], ['TRACTION_CONTROL', 'Control de tracción']].map(([section, title]) => ({ file: 'electronics.ini', title, section, fields: [['PRESENT', 'El auto lo tiene', '', '', YES_NO], ['ACTIVE', 'Arranca prendido', '', '', YES_NO], ['SLIP_RATIO_LIMIT', 'Deslizamiento que permite', '', 'Más bajo, interviene antes.'], ['RATE_HZ', 'Veces por segundo que actúa', 'Hz'], ['MIN_SPEED_KMH', 'Actúa desde', 'km/h'], ['CURVE', 'Tabla de niveles', '']] })),
    { file: 'electronics.ini', title: 'Diferencial por frenos', section: 'EDL', fields: [['PRESENT', 'El auto lo tiene', '', '', YES_NO], ['ACTIVE', 'Arranca prendido', '', '', YES_NO], ['MAX_SPIN_POWER', 'Patinaje permitido al acelerar', ''], ['MAX_SPIN_COAST', 'Patinaje permitido al soltar', ''], ['BRAKE_TORQUE_POWER', 'Freno que aplica al acelerar', 'Nm'], ['BRAKE_TORQUE_COAST', 'Freno que aplica al soltar', 'Nm']] },
  ],
};
export const TYRE_FIELDS = TYRE;

const WHEELS = { LF: 'delantera izquierda', RF: 'delantera derecha', LR: 'trasera izquierda', RR: 'trasera derecha' };
const CONTROLS = {
  PRESSURE: 'Presión', CAMBER: 'Comba', TOE_OUT: 'Convergencia', SPRING_RATE: 'Resorte', ROD_LENGTH: 'Altura', DAMP_BUMP: 'Compresión lenta', DAMP_FAST_BUMP: 'Compresión rápida',
  DAMP_REBOUND: 'Rebote lento', DAMP_FAST_REBOUND: 'Rebote rápido', BUMP_STOP_RATE: 'Dureza de topes', PACKER_RANGE: 'Recorrido', ARB_FRONT: 'Barra de adelante', ARB_REAR: 'Barra de atrás',
  DIFF_POWER: 'Diferencial al acelerar', DIFF_COAST: 'Diferencial al soltar', DIFF_PRELOAD: 'Precarga del diferencial', FRONT_BIAS: 'Distribución de freno (% adelante)', BRAKE_POWER_MULT: 'Fuerza de frenado', ENGINE_LIMITER: 'Potencia del motor', FUEL: 'Nafta', STEER_ASSIST: 'Dirección asistida',
};
export function controlName(name) {
  const wheel = name.match(/^(.+)_(LF|RF|LR|RR)$/);
  if (wheel) return `${CONTROLS[wheel[1]] || wheel[1]}, ${WHEELS[wheel[2]]}`;
  const wing = name.match(/^WING_(\d+)$/);
  return wing ? `Ala ${wing[1]}` : CONTROLS[name] || name;
}
