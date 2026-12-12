import { ShieldCheckIcon } from '@heroicons/react/24/outline';

// Página sin enlaces en la web: solo se entra por /privacidad (la URL que pide Meta).
// No tiene entrada en SeoManager, así que queda con noindex.

const UPDATED = '11 de diciembre de 2026';

const contactLinks = [
  { label: 'Instagram @cadpotorneos', href: 'https://www.instagram.com/cadpotorneos' },
  { label: 'Facebook CADPO Torneos', href: 'https://www.facebook.com/cadpotorneos' },
  { label: 'Discord de CADPO', href: 'https://discord.gg/cHMuEPT' },
];

const sections = [
  {
    title: 'Quiénes somos',
    body: [
      'CADPO TORNEOS (Comunidad Argentina De Pilotos Online) organiza campeonatos de automovilismo virtual en Assetto Corsa. Esta política explica qué datos recibimos en cadpotorneos.com y en nuestras cuentas de Instagram, Facebook y TikTok, para qué los usamos y cómo podés pedir que los borremos.',
    ],
  },
  {
    title: 'Qué datos recibimos',
    items: [
      'Inscripción a campeonatos: nombre, provincia, localidad, teléfono, usuario de Instagram, cuenta de Steam, auto elegido y modalidad. Los cargás vos en el formulario.',
      'Carreras: nombre de piloto, tiempos, posiciones, sanciones y apelaciones que surgen de los servidores de carrera.',
      'Denuncias: la fecha, la tanda, el minuto de la repetición, el piloto denunciado y la descripción que escribas.',
      'Votaciones: un identificador anónimo guardado en tu navegador y una huella cifrada de tu conexión, para que cada persona vote una sola vez. No guardamos tu dirección IP legible.',
      'Ayrton, el asistente de la web: tus preguntas se procesan con un servicio de inteligencia artificial para responderte. Solo registramos el consumo del servicio, no tus datos personales.',
      'Mensajes en Instagram y Facebook: cuando nos escribís recibimos tu nombre o usuario y el contenido del mensaje. Si mandás un mensaje de voz, lo pasamos a texto para poder responderte y el archivo de audio se borra de nuestro servidor dentro de los 7 días.',
    ],
  },
  {
    title: 'Para qué los usamos',
    items: [
      'Organizar los campeonatos: inscripciones, grillas, resultados, sanciones y comunicaciones con los pilotos.',
      'Publicar resultados, tablas y estadísticas. El nombre de piloto, el número, el auto y los resultados se muestran en la web y en nuestras redes.',
      'Responder consultas por mensaje. Algunas respuestas a preguntas frecuentes se preparan con ayuda de herramientas automáticas.',
    ],
  },
  {
    title: 'Con quién se comparten',
    body: [
      'No vendemos ni cedemos tus datos. Solo intervienen los servicios que hacen funcionar la web y las redes: el alojamiento del sitio, Meta (Instagram y Facebook), el servicio de inteligencia artificial de Ayrton y Steam o Assetto Corsa para correr en los servidores. Tu teléfono no se publica.',
    ],
  },
  {
    title: 'Cuánto tiempo los guardamos',
    body: [
      'Los datos de inscripción y los resultados se conservan mientras forman parte del historial de los campeonatos. Los audios de mensajes se borran dentro de los 7 días; queda solo el texto de la consulta. Podés pedir que borremos tus datos en cualquier momento.',
    ],
  },
  {
    title: 'Cookies y almacenamiento del navegador',
    body: [
      'La web no usa cookies de publicidad ni herramientas de análisis de terceros. Solo guarda en tu navegador el identificador anónimo de las votaciones y, para los administradores, la sesión del panel.',
    ],
  },
  {
    title: 'Tus derechos y cómo borrar tus datos',
    body: [
      'Podés pedir ver, corregir o eliminar tus datos escribiéndonos por cualquiera de los canales de contacto de abajo, con el asunto "Datos personales". Te respondemos lo antes posible. Si pedís la eliminación, borramos tus datos de inscripción, mensajes y transcripciones; los resultados de carreras ya disputadas pueden quedar con el nombre de piloto reemplazado por uno anónimo.',
      'Estos derechos están reconocidos por la Ley 25.326 de Protección de Datos Personales de Argentina. La Agencia de Acceso a la Información Pública es el organismo de control y recibe denuncias y reclamos de quienes consideren que no se respetaron sus derechos.',
    ],
  },
  {
    title: 'Cambios en esta política',
    body: [
      'Si cambiamos esta política, publicamos la nueva versión en esta misma página con la fecha de actualización.',
    ],
  },
];

export default function Privacy() {
  return (
    <main className="animate-fade-in">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="border-b border-racing-border pb-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-racing-red"><ShieldCheckIcon className="h-4 w-4"/>Datos personales</p>
          <h1 className="mt-2 font-racing text-4xl font-bold uppercase text-white sm:text-5xl">Política de privacidad</h1>
          <p className="mt-3 text-sm text-gray-500">Última actualización: {UPDATED}</p>
        </header>
        <div className="mt-8 space-y-8">
          {sections.map(section => (
            <section key={section.title}>
              <h2 className="font-racing text-2xl font-bold uppercase text-white">{section.title}</h2>
              {section.body?.map(text => <p key={text} className="mt-3 text-sm leading-relaxed text-gray-300 sm:text-base">{text}</p>)}
              {section.items ? (
                <ul className="mt-3 space-y-2">
                  {section.items.map(text => <li key={text} className="flex gap-3 text-sm leading-relaxed text-gray-300 sm:text-base"><span className="mt-2 h-1.5 w-1.5 shrink-0 bg-racing-red"/><span>{text}</span></li>)}
                </ul>
              ) : null}
            </section>
          ))}
          <section className="border border-racing-border bg-racing-card/60 p-5">
            <h2 className="font-racing text-2xl font-bold uppercase text-white">Contacto</h2>
            <p className="mt-2 text-sm text-gray-400">Para cualquier consulta sobre tus datos escribinos por:</p>
            <ul className="mt-3 flex flex-wrap gap-3">
              {contactLinks.map(link => <li key={link.href}><a href={link.href} target="_blank" rel="noreferrer" className="inline-flex border border-racing-red/50 px-4 py-2 text-xs font-bold uppercase text-white transition hover:bg-racing-red">{link.label}</a></li>)}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
