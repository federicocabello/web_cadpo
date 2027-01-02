import { BiasCases, CamberCases, GripCurve, PedalTravel, TyreTemperatures, WeightTransfer } from '../components/SetupFigures';

// Guía del Taller. Para sumar un tema se agrega otro elemento a esta lista: la página arma sola el índice.
// secciones: texto y, si hace falta, un dibujo (o una imagen) con su epígrafe.
// imagen: captura del taller 3D guardada en public/taller3d/guia.
// pasos: cómo ajustarlo en pista. sintomas: qué se siente y qué tocar. tituloPasos y tituloSintomas cambian esos dos títulos.
export const setupTopics = [
  {
    id: 'presion-de-freno',
    titulo: 'Presión de freno',
    resumen: 'Es la fuerza máxima que hacen los frenos cuando pisás el pedal a fondo.',
    secciones: [
      {
        titulo: 'Qué cambia',
        parrafos: [
          'Un neumático frena más cuanto más lo apretás, hasta que llega a su límite de agarre. Si te pasás, la rueda se bloquea: patina, frena menos y ya no dobla. La mejor frenada es la que se queda justo antes de ese punto.',
        ],
        figura: <GripCurve />,
        epigrafe: 'Pasado el límite, pisar más el pedal alarga la frenada.',
      },
      {
        titulo: 'Cómo se siente en el pedal',
        parrafos: [
          'La presión decide en qué parte del recorrido aparece ese límite. Con mucha presión llega enseguida y cuesta dosificar. Con menos, tenés más recorrido útil para frenar justo.',
          'Si bajás demasiado, ni con el pedal a fondo llegás al límite y vas a necesitar más metros para parar.',
        ],
        figura: <PedalTravel />,
        epigrafe: 'Ejemplo para una misma frenada. El punto exacto cambia con el auto, el neumático, la pista y la velocidad.',
      },
    ],
    pasos: [
      'Con las gomas en temperatura, elegí la frenada más fuerte del circuito y hacela siempre en la misma referencia.',
      'Empezá con la presión en 100% y pisá a fondo, con el volante derecho.',
      'Si bloquea, bajá de a 2 o 3 puntos y repetí hasta que quede apenas al borde.',
      'Probá las curvas lentas. A menos velocidad hay menos carga aerodinámica y la rueda bloquea más fácil, así que ahí vas a tener que pisar menos.',
      'Hacé varias vueltas seguidas antes de darlo por bueno.',
    ],
    sintomas: [
      { siente: 'Bloquea apenas tocás el pedal', cambio: 'Bajá la presión.' },
      { siente: 'Pisás a fondo, no bloquea nunca y te pasás de largo', cambio: 'Subí la presión.' },
      { siente: 'Bloquea al final de la frenada, ya con poca velocidad', cambio: 'Soltá el pedal de a poco a medida que el auto frena. Si te sigue pasando, bajá un poco la presión.' },
      { siente: 'Bloquean siempre las ruedas del mismo eje', cambio: 'Revisá primero la distribución. La presión sola no lo arregla.' },
    ],
    nota: 'Si tu pedal tiene celda de carga, calibrá antes la fuerza máxima en el simulador. Una presión buena para otro piloto puede no servirte a vos.',
  },
  {
    id: 'distribucion-de-freno',
    titulo: 'Distribución de freno',
    resumen: 'Es cómo se reparte la frenada entre las ruedas de adelante y las de atrás. Un 68% quiere decir 68 adelante y 32 atrás.',
    secciones: [
      {
        titulo: 'Por qué va más freno adelante',
        parrafos: [
          'Al frenar, el peso del auto se va hacia adelante. Las ruedas delanteras quedan más apoyadas y aguantan más freno; las traseras se descargan y bloquean con menos.',
          'Por eso el reparto casi siempre queda por encima del peso que el auto lleva adelante cuando está quieto. Si tiene 52% del peso adelante, el freno va a pedir más que eso.',
        ],
        figura: <WeightTransfer />,
        epigrafe: 'Carga sobre cada eje, con números de ejemplo.',
      },
      {
        titulo: 'Qué pasa si te vas para un lado o para el otro',
        parrafos: [
          'La idea es que los dos ejes lleguen casi juntos al límite, con el delantero apenas antes. Así, si te pasás, el auto sigue derecho y no se te cruza.',
        ],
        figura: <BiasCases />,
        epigrafe: 'Entrada a una curva a la derecha. Los porcentajes son de ejemplo: cada auto tiene su punto.',
      },
    ],
    pasos: [
      'Dejá primero la presión en un valor que te permita llegar al límite.',
      'Arrancá del reparto que trae el auto y frená fuerte en línea recta. Fijate qué eje bloquea primero.',
      'Si bloquean las de adelante, llevá el reparto hacia atrás. Si bloquean las de atrás, llevalo hacia adelante. De a medio punto o un punto.',
      'Después probá frenar doblando, soltando el pedal hacia el centro de la curva. Si la cola se mueve de más, volvé un paso hacia adelante.',
      'Cuando encontraste el punto, repasá la presión: al mover el reparto puede cambiar.',
    ],
    sintomas: [
      { siente: 'Frenás, girás el volante y el auto sigue derecho', cambio: 'Pasá un poco de freno hacia atrás.' },
      { siente: 'La cola se mueve o se cruza al frenar', cambio: 'Pasá un poco de freno hacia adelante.' },
      { siente: 'Se cruza justo cuando bajás un cambio', cambio: 'Bajá los cambios más tarde. En los autos de tracción trasera, el freno motor se suma al freno de atrás.' },
      { siente: 'Bloquean los dos ejes a la vez', cambio: 'El reparto está bien. Bajá la presión o pisá menos.' },
    ],
    nota: 'El punto justo cambia durante la carrera, con el combustible y el desgaste de las gomas. Si el auto te deja moverlo desde la butaca, practicalo antes.',
  },
  {
    id: 'comba',
    titulo: 'Comba',
    resumen: 'Es la inclinación de la rueda mirando el auto de frente. También se la llama caída o camber, y se mide en grados.',
    secciones: [
      {
        titulo: 'Para qué se inclina la rueda',
        parrafos: [
          'Cuando doblás, el auto se inclina hacia afuera y arrastra a las ruedas con él. La goma de afuera, que es la que más trabaja, queda apoyada sobre un borde.',
          'Con comba negativa la rueda ya sale inclinada para el otro lado. Entonces, en plena curva, queda casi derecha y apoya toda la banda.',
        ],
        figura: <CamberCases />,
        epigrafe: 'Rueda delantera derecha vista de frente, con el centro del auto a la derecha del dibujo. La inclinación está exagerada para que se note.',
      },
      {
        titulo: 'Lo que perdés a cambio',
        parrafos: [
          'En la recta pasa lo contrario: con comba negativa apoya más el borde de adentro. Tenés menos goma para frenar y acelerar, y ese borde se calienta y se gasta antes. Por eso se busca la mínima que haga trabajar bien a la goma en la curva.',
        ],
      },
    ],
    pasos: [
      'Dejá primero la presión de las gomas en su punto. Si está mal, las temperaturas te van a confundir.',
      'Da varias vueltas parejas y mirá la temperatura de adentro, del centro y de afuera de cada goma delantera.',
      'El borde de adentro tiene que quedar algo más caliente que el de afuera. Si la diferencia es muy grande, sacá comba negativa. Si el de afuera está más caliente, agregá.',
      'Movela de a poco, igual de los dos lados, y volvé a medir con el mismo ritmo.',
      'Repasá las frenadas: si ahora bloquea antes, puede ser que te hayas pasado.',
    ],
    sintomas: [
      { siente: 'En la mitad de la curva la trompa se va hacia afuera y la goma se calienta del lado de afuera', cambio: 'Agregá comba negativa adelante.' },
      { siente: 'Bloquea fácil en la recta y la goma se calienta del lado de adentro', cambio: 'Sacá comba negativa adelante.' },
      { siente: 'Patina al acelerar derecho con tracción trasera', cambio: 'Probá con un poco menos de comba negativa atrás.' },
    ],
    nota: 'Solo la podés cambiar si el campeonato libera ese ajuste. En los de setup fijo te sirve para entender por qué el auto dobla y gasta las gomas de esa manera.',
  },
  {
    id: 'convergencia',
    titulo: 'Convergencia',
    resumen: 'Es hacia dónde apuntan las ruedas mirando el auto desde arriba. Si se miran entre sí hay convergencia; si apuntan hacia afuera, divergencia. En los simuladores aparece como toe.',
    secciones: [
      {
        titulo: 'Qué cambia adelante',
        parrafos: [
          'Con un poco de divergencia, el auto responde antes cuando empezás a girar el volante. A cambio queda más nervioso en la recta.',
          'Con convergencia pasa al revés: va más firme derecho y tarda más en meterse en la curva.',
        ],
        imagen: { src: 'convergencia.webp', alt: 'Ruedas delanteras del Gol G2 con llantas de alinear, vistas desde arriba, con una línea blanca derecha y otra violeta que sigue a cada rueda' },
        epigrafe: 'La línea blanca va derecha y la violeta sigue a la rueda. El ángulo está muy exagerado.',
      },
      {
        titulo: 'Qué cambia atrás',
        parrafos: [
          'La convergencia atrás sostiene la cola, sobre todo al acelerar y al frenar. Si le ponés de más, al auto le cuesta doblar. La divergencia atrás suelta la cola y es difícil de manejar.',
          'En los dos ejes, cuanto más torcidas van las ruedas, más arrastran. Perdés velocidad en la recta y las gomas se calientan y se gastan antes.',
        ],
      },
    ],
    pasos: [
      'Fijate primero qué significa el signo en tu auto. En algunos mods positivo es convergencia y en otros es al revés.',
      'Arrancá del valor original y movelo de a un paso, igual de los dos lados.',
      'Para la respuesta en la entrada, probá adelante. Para la estabilidad de la cola, probá atrás.',
      'Compará también la velocidad al final de la recta y la temperatura de las gomas.',
    ],
    sintomas: [
      { siente: 'Girás el volante y tarda en meterse en la curva', cambio: 'Sacá convergencia adelante, o agregá apenas de divergencia.' },
      { siente: 'En la recta va de un lado para el otro y tenés que corregir', cambio: 'Sacá divergencia adelante.' },
      { siente: 'La cola se mueve al frenar o al acelerar', cambio: 'Agregá un poco de convergencia atrás.' },
    ],
    nota: 'Es un ajuste muy sensible: un cambio chico se siente mucho. Revisalo de nuevo si cambiás la comba.',
  },
  {
    id: 'avance',
    titulo: 'Avance',
    resumen: 'Es la inclinación hacia atrás del eje sobre el que gira la rueda delantera, mirando el auto de costado. También se lo llama caster.',
    secciones: [
      {
        titulo: 'Para qué sirve',
        parrafos: [
          'Con avance, el volante tiende a volver solo al centro y el auto va más firme en la recta.',
          'Además, cuando girás, la rueda de afuera gana comba negativa y apoya mejor. Esa ayuda aparece solo al doblar, así que en la recta la goma sigue apoyando pareja.',
        ],
        imagen: { src: 'avance.webp', alt: 'Rueda delantera del Gol G2 girada, con el eje de giro en violeta inclinado hacia atrás y una línea blanca vertical' },
        epigrafe: 'En violeta, el eje sobre el que gira la rueda. En blanco, la vertical.',
      },
      {
        titulo: 'Lo que perdés a cambio',
        parrafos: ['El volante se pone más pesado. Con mucho avance, en una curva lenta la rueda puede inclinarse de más.'],
      },
    ],
    pasos: [
      'Elegí una curva lenta y una rápida, y da varias vueltas con el valor original.',
      'Subí el avance de a medio grado y fijate cómo apoya la trompa en la mitad de la curva.',
      'Si lo subís, revisá la comba: puede que necesites menos.',
      'Quedate con un peso de volante que puedas sostener toda la carrera.',
    ],
    sintomas: [
      { siente: 'El volante está muy liviano y no vuelve al centro', cambio: 'Agregá avance.' },
      { siente: 'Le falta apoyo a la trompa con el volante muy girado', cambio: 'Agregá avance de a poco.' },
      { siente: 'El volante está tan pesado que te cansa o el motor del volante se satura', cambio: 'Sacá avance, o bajá la fuerza del volante en el simulador.' },
    ],
    nota: 'No todos los autos de Assetto Corsa dejan cambiarlo. Si no lo ves en el setup, viene fijo.',
  },
  {
    id: 'presion-de-gomas',
    titulo: 'Presión de gomas',
    resumen: 'Es el aire que tiene cada goma, medido en psi. Lo que importa es la presión en caliente, la que tiene después de varias vueltas.',
    secciones: [
      {
        titulo: 'Cómo apoya la goma',
        parrafos: [
          'Con poca presión la goma se aplasta, trabaja con los bordes y se mueve de más. Con mucha presión se infla en el centro y apoya menos.',
          'En el punto justo trabaja toda la banda. Ese punto depende de cada goma: el valor de otro auto o de otro mod no te sirve.',
        ],
        imagen: { src: 'presion-de-gomas.webp', alt: 'Goma delantera del Gol G2 con poca presión: las franjas de los bordes en rojo y la del centro en gris' },
        epigrafe: 'Goma con poca presión. En rojo, la parte que trabaja de más; en gris, la que casi no apoya.',
      },
      {
        titulo: 'En frío y en caliente',
        parrafos: ['El aire se dilata con la temperatura, así que la presión sube en las primeras vueltas. Por eso en boxes se carga menos de lo que buscás. Con calor sube más y con frío sube menos.'],
      },
    ],
    pasos: [
      'Averiguá la presión en caliente que pide esa goma. Muchos mods la muestran en la aplicación de neumáticos.',
      'Girá hasta que la presión deje de subir y anotá el valor de las cuatro.',
      'Corregí en boxes la diferencia. Si quedó 2 psi arriba, cargá alrededor de 2 menos.',
      'Volvé a girar al mismo ritmo y comprobá. Cada goma puede necesitar un valor distinto.',
      'Repetilo si cambia mucho la temperatura de la pista.',
    ],
    sintomas: [
      { siente: 'El auto responde tarde y las gomas se calientan mucho en los bordes', cambio: 'Subí la presión.' },
      { siente: 'Resbala, rebota y el centro de la goma está más caliente', cambio: 'Bajá la presión.' },
      { siente: 'Anda bien al principio y empeora con las vueltas', cambio: 'Fijate si la presión se pasó del valor justo. Si es así, arrancá con menos.' },
    ],
    nota: 'Dejá bien la presión antes de tocar la comba o la suspensión. Si está mal, cualquier otra prueba te va a confundir.',
  },
  {
    id: 'temperatura-de-gomas',
    titulo: 'Temperatura de gomas',
    resumen: 'Comparando cuánto se calienta la goma afuera, en el centro y adentro, sabés si la presión y la comba están bien.',
    secciones: [
      {
        titulo: 'Qué te dice cada parte',
        parrafos: [
          'La parte que más apoya es la que más se calienta. Afuera es el borde más lejano al auto y adentro, el que mira al chasis.',
          'Lo normal es que adentro esté un poco más caliente que afuera, por la comba negativa, y que el centro quede entre los dos.',
          'Si el centro se aparta de los dos bordes, el problema es la presión. Si la diferencia está entre un borde y el otro, mirá la comba.',
        ],
        figura: <TyreTemperatures />,
        epigrafe: 'Rueda delantera derecha vista de frente. En rojo, la parte que trabaja de más. Las temperaturas son de ejemplo: compará la diferencia entre zonas, no el número.',
      },
      {
        titulo: 'Cuánta diferencia es normal',
        parrafos: ['Como guía, hasta unos 5 °C entre una zona y la de al lado, y no más de 10 °C entre adentro y afuera. Cada goma y cada circuito pueden pedir algo distinto.'],
      },
      {
        titulo: 'El rango en el que más agarra',
        parrafos: [
          'Fría, la goma patina. Pasada de temperatura, también pierde agarre y se gasta antes. En el medio hay un rango en el que rinde mejor.',
          'Ese rango depende del compuesto y del mod, así que no uses el número de otro auto.',
        ],
      },
    ],
    tituloPasos: 'Cómo medirla en pista',
    pasos: [
      'Da al menos 6 vueltas parejas. Si cambiás el ritmo, la temperatura cambia con vos.',
      'Leé las cuatro gomas siempre en el mismo lugar de la pista. Después de una curva larga vas a ver valores distintos que al final de una recta.',
      'Corregí primero la presión, hasta que el centro quede entre los dos bordes.',
      'Después corregí la comba mirando la diferencia entre adentro y afuera.',
      'Cambiá una sola cosa por vez y volvé a medir con el mismo ritmo.',
      'Si después tocás resortes, barras, altura o convergencia, medí de nuevo: también cambian cómo apoya la goma.',
    ],
    tituloSintomas: 'Qué ves y qué tocar',
    sintomas: [
      { siente: 'Afuera más caliente que adentro', cambio: 'Falta comba negativa. Agregá de a poco.' },
      { siente: 'Adentro mucho más caliente que afuera', cambio: 'Sobra comba negativa. Sacá de a poco.' },
      { siente: 'Los dos bordes más calientes que el centro', cambio: 'Falta presión. Subila.' },
      { siente: 'El centro más caliente que los dos bordes', cambio: 'Sobra presión. Bajala.' },
      { siente: 'Toda la goma fría', cambio: 'Dale más vueltas antes de exigirla. Si nunca llega, probá una más blanda, si tu campeonato lo permite.' },
      { siente: 'Toda la goma pasada de temperatura', cambio: 'Manejá más suave, sin que deslice. Si sigue igual, probá una más dura, si tu campeonato lo permite.' },
    ],
    nota: 'Aunque corras con setup fijo, te sirve: si las gomas se pasan de temperatura, estás deslizando de más en alguna parte de la vuelta.',
  },
  {
    id: 'altura',
    titulo: 'Altura',
    resumen: 'Es la distancia entre el auto y el piso. Se regula por separado adelante y atrás.',
    secciones: [
      {
        titulo: 'Bajo o alto',
        parrafos: [
          'Un auto bajo mueve menos peso de un lado al otro y suele agarrar mejor. Pero si toca el piso en un pozo o en un piano, pierde agarre de golpe.',
          'Uno más alto pasa mejor los pianos y el piso roto, aunque se inclina más y tarda más en responder.',
        ],
        imagen: { src: 'altura.webp', alt: 'Gol G2 de costado, con la cola más alta que la trompa y una regla violeta en cada eje' },
        epigrafe: 'La cola más alta que la trompa. Las reglas violetas marcan la altura en cada eje.',
      },
      {
        titulo: 'La diferencia entre trompa y cola',
        parrafos: ['Levantar la cola, o bajar la trompa, suele ayudar al auto a doblar y dejar la cola más suelta. Al revés queda más firme. En autos con mucha carga aerodinámica este cambio se siente todavía más.'],
      },
    ],
    pasos: [
      'Empezá con la altura original y bajá de a pocos milímetros, los dos ejes por igual.',
      'Pasá por los pianos y los pozos del circuito a ritmo de carrera, con el tanque lleno.',
      'Si escuchás que toca, volvé a subir hasta que deje de hacerlo.',
      'Recién ahí probá una diferencia chica entre adelante y atrás.',
      'Respetá la altura mínima del reglamento.',
    ],
    sintomas: [
      { siente: 'Golpea en los pianos o en los pozos y el auto se va', cambio: 'Subí la altura del eje que toca.' },
      { siente: 'Al frenar fuerte la trompa toca el piso', cambio: 'Subí un poco adelante o poné resortes más duros adelante.' },
      { siente: 'Le cuesta doblar en todas las curvas', cambio: 'Bajá apenas la trompa o subí apenas la cola.' },
    ],
    nota: 'Al cambiar la altura también se pueden mover la comba y la convergencia. Revisalas después.',
  },
  {
    id: 'resortes',
    titulo: 'Resortes',
    resumen: 'Sostienen el peso del auto. Su dureza decide cuánto se hunde al frenar y cuánto se inclina al doblar.',
    secciones: [
      {
        titulo: 'Blandos o duros',
        parrafos: [
          'Los resortes blandos copian mejor el piso y dan tracción, pero el auto se mueve mucho. Los duros lo mantienen quieto y responde más rápido, pero salta si el circuito tiene pozos.',
        ],
        imagen: { src: 'resortes.webp', alt: 'Gol G2 transparente inclinado en una curva, con los resortes a la vista y la carga de cada rueda pintada en el piso' },
        epigrafe: 'El auto doblando a la izquierda. En naranja, las ruedas de afuera, que llevan más peso; en verde oscuro, las de adentro.',
      },
      {
        titulo: 'La relación entre los dos ejes',
        parrafos: ['En la curva, el eje más duro es el que pierde agarre primero. Si endurecés adelante, la trompa tiende a irse hacia afuera. Si endurecés atrás, la cola se suelta.'],
      },
    ],
    pasos: [
      'Definí primero la dureza general: lo más blando que puedas sin que el auto toque el piso ni se mueva de más.',
      'Después ajustá la relación entre los ejes, cambiando uno solo por vez.',
      'Probá en una curva larga, donde el auto se queda apoyado varios segundos.',
      'Al terminar, revisá la altura. En algunos mods cambia con el resorte.',
    ],
    sintomas: [
      { siente: 'En la mitad de la curva la trompa se va hacia afuera', cambio: 'Ablandá adelante o endurecé atrás.' },
      { siente: 'En la mitad de la curva la cola se va', cambio: 'Ablandá atrás o endurecé adelante.' },
      { siente: 'Salta y pierde agarre en el piso roto', cambio: 'Ablandá los dos ejes.' },
      { siente: 'Se hunde mucho al frenar', cambio: 'Endurecé adelante.' },
    ],
    nota: 'Si cambiás bastante los resortes, los amortiguadores pueden quedar mal. Repasalos después.',
  },
  {
    id: 'barras-estabilizadoras',
    titulo: 'Barras estabilizadoras',
    resumen: 'Unen la rueda izquierda con la derecha de un mismo eje. Frenan la inclinación en la curva y casi no actúan en la recta.',
    secciones: [
      {
        titulo: 'Cómo cambian el auto',
        parrafos: [
          'Cuando el auto se inclina, la barra se retuerce y pasa peso a la rueda de afuera. Cuanto más dura, más peso pasa y antes llega al límite ese eje.',
          'Por eso sirven para equilibrar el auto en la curva sin cambiar los resortes. Suelen ser lo más rápido de probar.',
        ],
        imagen: { src: 'barras-estabilizadoras.webp', alt: 'Gol G2 transparente doblando, con las barras estabilizadoras de los dos ejes en violeta' },
        epigrafe: 'En violeta, las dos barras. La de adelante está más dura y su rueda de adentro casi no apoya.',
      },
    ],
    pasos: [
      'Elegí una curva de velocidad media y larga, donde se note para qué lado se va el auto.',
      'Cambiá una sola barra, de a uno o dos puntos.',
      'Conviene ablandar el eje que pierde agarre antes que endurecer el otro.',
      'Pasá por los pianos: una barra muy dura levanta la rueda de adentro.',
    ],
    sintomas: [
      { siente: 'La trompa se va hacia afuera en plena curva', cambio: 'Ablandá la barra de adelante o endurecé la de atrás.' },
      { siente: 'La cola se va en plena curva', cambio: 'Ablandá la barra de atrás o endurecé la de adelante.' },
      { siente: 'La rueda de adentro patina al acelerar en la salida', cambio: 'Ablandá la barra del eje que tiene la tracción.' },
    ],
  },
  {
    id: 'amortiguadores',
    titulo: 'Amortiguadores',
    resumen: 'Controlan la velocidad con la que se mueve la suspensión. La compresión actúa cuando la rueda sube y la recuperación cuando vuelve a bajar.',
    secciones: [
      {
        titulo: 'Qué hace cada parte',
        parrafos: [
          'Si faltan amortiguadores, el auto sigue hamacándose después de cada pozo. Si sobran, la goma no llega a copiar el piso y salta.',
          'La compresión, o bump, se nota al pisar un piano y al cargar una rueda. La recuperación, o rebound, se nota cuando esa rueda se descarga.',
        ],
        imagen: { src: 'amortiguadores.webp', alt: 'Rueda delantera del Gol G2 subiendo a un piano rojo y blanco, con el resorte y el amortiguador a la vista' },
        epigrafe: 'La rueda sube al piano y el amortiguador se comprime.',
      },
      {
        titulo: 'Lentos y rápidos',
        parrafos: ['Algunos autos separan los dos ajustes en lento y rápido. Se refiere a la velocidad del amortiguador, no a la del auto. Los lentos actúan cuando frenás, doblás o acelerás. Los rápidos, cuando pisás un piano o un pozo.'],
      },
    ],
    pasos: [
      'Dejalos para el final, cuando ya estén bien las gomas, la altura, los resortes y las barras.',
      'Pasá siempre por el mismo piano y a la misma velocidad.',
      'Si el auto queda rebotando, subí de a un punto la recuperación.',
      'Si pega seco o salta, bajá la compresión.',
      'Probá los dos ejes por separado.',
    ],
    sintomas: [
      { siente: 'Después de un pozo sigue subiendo y bajando', cambio: 'Agregá recuperación.' },
      { siente: 'Pega seco en los pianos y se corre', cambio: 'Sacá compresión, la rápida si está separada.' },
      { siente: 'Pierde agarre cuando hay varios pozos seguidos', cambio: 'Sacá recuperación: la rueda no llega a bajar entre uno y otro.' },
      { siente: 'Cae muy de golpe sobre la trompa al frenar', cambio: 'Agregá compresión lenta adelante.' },
    ],
    nota: 'En cada mod los puntos pueden ir para distinto lado. Probá primero un cambio grande para saber cuál es más duro.',
  },
  {
    id: 'diferencial',
    titulo: 'Diferencial',
    resumen: 'Reparte la fuerza entre las dos ruedas que tienen tracción y las deja girar a distinta velocidad en la curva. El bloqueo dice cuánto las ata entre sí.',
    secciones: [
      {
        titulo: 'Al acelerar',
        parrafos: [
          'En la curva, la rueda de adentro queda descargada. Con poco bloqueo patina y se pierde la fuerza. Con más bloqueo empujan las dos.',
          'Si te pasás depende de la tracción. Con tracción delantera, el volante tira y la trompa se va hacia afuera. Con trasera, las dos ruedas pueden patinar juntas y la cola se va.',
        ],
        imagen: { src: 'diferencial.webp', alt: 'Eje delantero del Gol G2 transparente con el diferencial en violeta y una flecha de fuerza en cada rueda' },
        epigrafe: 'Acelerando en una curva a la izquierda. La flecha muestra la fuerza que hace cada rueda.',
      },
      {
        titulo: 'Al soltar y la precarga',
        parrafos: [
          'El bloqueo al soltar, o coast, trabaja en la entrada a la curva. Más bloqueo da estabilidad; menos deja que el auto gire.',
          'La precarga es el bloqueo que queda siempre, aun sin acelerar ni frenar. Con más, el paso de soltar a acelerar es más suave, pero el auto dobla menos.',
        ],
      },
    ],
    pasos: [
      'Separá el problema: si pasa al entrar, mirá el bloqueo al soltar. Si pasa al salir, mirá el de acelerar.',
      'Usá una curva lenta en segunda o tercera, donde la rueda de adentro patina más fácil.',
      'Movelo de a 5 o 10 puntos y repetí la misma salida.',
      'Dejá la precarga para el final y con cambios chicos.',
    ],
    sintomas: [
      { siente: 'Acelerás a la salida y patina una sola rueda', cambio: 'Agregá bloqueo al acelerar.' },
      { siente: 'Tracción delantera: acelerás y el auto se abre', cambio: 'Sacá bloqueo al acelerar.' },
      { siente: 'Tracción trasera: acelerás y la cola se va de golpe', cambio: 'Sacá bloqueo al acelerar de a poco.' },
      { siente: 'La cola se mueve cuando soltás el acelerador', cambio: 'Agregá bloqueo al soltar.' },
      { siente: 'Soltás el acelerador y no quiere entrar en la curva', cambio: 'Sacá bloqueo al soltar o precarga.' },
    ],
  },
  {
    id: 'relacion-diferencial',
    titulo: 'Relación del diferencial',
    resumen: 'Es la relación final: cambia todas las marchas a la vez. Una corta empuja más; una larga llega a más velocidad.',
    secciones: [
      {
        titulo: 'Un solo número para toda la caja',
        parrafos: [
          'Es lo primero que conviene ajustar en cada circuito. Si es muy corta, llegás al corte antes de que termine la recta. Si es muy larga, el motor queda sin fuerza en la última marcha.',
          'Un número más alto es una relación más corta. En el setup del juego la vas a encontrar como relación final.',
        ],
      },
      {
        titulo: 'No es el bloqueo del diferencial',
        parrafos: ['El bloqueo reparte la fuerza entre las dos ruedas y es otro ajuste. Un campeonato puede liberar uno y dejar fijo el otro.'],
      },
    ],
    pasos: [
      'Buscá la recta más larga y fijate a cuántas vueltas llega el motor en la última marcha.',
      'Ajustá la relación para llegar cerca del corte justo al final de la recta.',
      'Dejá un margen: detrás de otro auto vas a llegar más rápido.',
      'Compará el tiempo de la vuelta entera, no solo la velocidad máxima.',
    ],
    sintomas: [
      { siente: 'Llega al corte antes de terminar la recta', cambio: 'Alargá la relación del diferencial.' },
      { siente: 'En la última marcha el motor no sube de vueltas', cambio: 'Acortá la relación del diferencial.' },
    ],
    nota: 'Es uno de los pocos ajustes que suelen quedar libres en nuestros campeonatos. Confirmalo siempre en el tuyo.',
  },
  {
    id: 'relaciones-de-caja',
    titulo: 'Relaciones de caja',
    resumen: 'Cada marcha tiene su propia relación. Una corta empuja más; una larga llega a más velocidad. Cambiar una no toca las demás.',
    secciones: [
      {
        titulo: 'Las marchas, una por una',
        parrafos: ['Lo ideal es que, al pasar un cambio, el motor caiga dentro de su zona de fuerza. También podés acomodar una marcha para no tener que cambiar en la mitad de una curva.'],
        imagen: { src: 'relaciones-de-caja.webp', alt: 'Interior de la caja con cinco pares de engranajes, con el de la marcha puesta en violeta' },
        epigrafe: 'Cinco pares de engranajes, uno por marcha. El violeta es el que está trabajando.',
      },
    ],
    pasos: [
      'Si también está libre la relación del diferencial, ajustala primero.',
      'Revisá la curva más lenta y elegí la marcha que te deje salir con fuerza.',
      'Fijate a cuántas vueltas cae el motor en cada cambio y acercá las marchas donde se queda sin fuerza.',
      'Compará el tiempo de la vuelta entera, no solo la velocidad máxima.',
    ],
    sintomas: [
      { siente: 'Al pasar un cambio el motor se queda sin fuerza', cambio: 'Acercá esa marcha a la anterior.' },
      { siente: 'Patina mucho en primera o segunda', cambio: 'Alargá esa marcha.' },
    ],
    nota: 'Algunos campeonatos liberan solo la relación del diferencial y dejan fijas las marchas. Confirmalo siempre en el tuyo.',
  },
  {
    id: 'carga-aerodinamica',
    titulo: 'Carga aerodinámica',
    resumen: 'Es la fuerza con la que el aire empuja el auto contra el piso. Da agarre en las curvas rápidas y resta velocidad en la recta.',
    secciones: [
      {
        titulo: 'Depende de la velocidad',
        parrafos: [
          'Si vas al doble de velocidad, el aire empuja cuatro veces más. Por eso el alerón se siente en las curvas rápidas y casi nada en las lentas.',
        ],
        imagen: { src: 'carga-aerodinamica.webp', alt: 'Gol G2 con un alerón y un labio delantero dibujados en violeta, y una flecha hacia abajo en cada eje' },
        epigrafe: 'Cada flecha es la carga sobre un eje. El alerón y el labio están dibujados como ejemplo: el auto no los trae.',
      },
      {
        titulo: 'El equilibrio entre trompa y cola',
        parrafos: ['Más alerón atrás sostiene la cola, pero en las curvas rápidas el auto dobla menos. Más carga adelante lo ayuda a doblar y puede dejar la cola nerviosa.'],
      },
    ],
    pasos: [
      'Resolvé primero las curvas lentas con las gomas y la suspensión.',
      'Después andá a la curva más rápida y fijate qué eje se va.',
      'Cambiá un punto por vez y anotá la velocidad al final de la recta.',
      'Quedate con lo que baje el tiempo de vuelta. En carrera también cuenta la velocidad para defenderte y pasar.',
    ],
    sintomas: [
      { siente: 'La cola se mueve solo en las curvas rápidas', cambio: 'Agregá alerón atrás o sacá carga adelante.' },
      { siente: 'No dobla solo en las curvas rápidas', cambio: 'Sacá alerón atrás o agregá carga adelante.' },
      { siente: 'Te pasan en la recta y las curvas rápidas te sobran', cambio: 'Sacá alerón, revisando que la cola siga firme.' },
    ],
    nota: 'Muchas de nuestras categorías no tienen alerón regulable. En esos autos este ajuste no aparece.',
  },
];
