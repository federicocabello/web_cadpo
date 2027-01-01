import { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Bars3Icon,
  XMarkIcon,
  HomeIcon,
  FlagIcon,
  ChartBarIcon,
  ArrowDownTrayIcon,
  PaintBrushIcon,
  PlayCircleIcon,
  TrophyIcon,
  RectangleStackIcon,
  WrenchScrewdriverIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'
import { authApi, championshipsApi, clubApi, eventsApi, pollsApi, projectsApi, replaysApi, siteApi, templatesApi } from '../services/api'
import useRunningServers from '../hooks/useRunningServers'
import { getLiveTimingEvents, getRunningEvents } from '../utils/weeklyChampionships'
import { parseCalendarDate } from '../utils/calendarDate'
import { CountryFlag } from './CountryFlag'
import ComplaintBanner from './ComplaintBanner'
import WrappedBanner from './WrappedBanner'
import TikTokIcon from './TikTokIcon'
import StopwatchIcon from './StopwatchIcon'
import {
  HomeIcon as HomeSolidIcon,
  TrophyIcon as TrophySolidIcon,
  FilmIcon as FilmSolidIcon,
  PaintBrushIcon as PaintBrushSolidIcon,
  FlagIcon as FlagSolidIcon,
  WrenchScrewdriverIcon as WrenchScrewdriverSolidIcon,
  ChartBarIcon as ChartBarSolidIcon,
  RectangleStackIcon as RectangleStackSolidIcon,
} from '@heroicons/react/24/solid'
import InstagramIcon from './InstagramIcon'

const WhatsAppIcon = ({ className = '' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="M12.04 2.8a8.95 8.95 0 0 0-7.64 13.62L3.2 21l4.7-1.17A8.96 8.96 0 1 0 12.04 2.8Zm0 1.82a7.14 7.14 0 0 1 6.05 10.93 7.14 7.14 0 0 1-9.72 2.65l-.32-.18-2.25.56.58-2.18-.2-.34a7.13 7.13 0 0 1 5.86-11.44Zm-3.1 3.68c-.17 0-.45.06-.69.32-.24.27-.9.88-.9 2.15s.92 2.5 1.05 2.67c.13.18 1.78 2.86 4.42 3.9 2.19.87 2.64.7 3.12.65.48-.04 1.55-.63 1.77-1.24.22-.61.22-1.13.15-1.24-.07-.11-.24-.18-.5-.31-.26-.13-1.55-.77-1.79-.85-.24-.09-.42-.13-.6.13-.17.26-.68.85-.83 1.02-.15.17-.31.2-.57.07-.26-.13-1.1-.4-2.09-1.29-.77-.69-1.29-1.53-1.44-1.79-.15-.26-.02-.4.11-.53.12-.12.26-.31.39-.46.13-.15.17-.26.26-.44.09-.17.04-.33-.02-.46-.07-.13-.58-1.43-.82-1.95-.21-.51-.43-.44-.6-.45h-.51Z" />
  </svg>
)

const DiscordIcon = ({ className = '' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="M19.54 5.34A17.16 17.16 0 0 0 15.3 4l-.52 1.06a15.5 15.5 0 0 0-5.55 0L8.7 4a17.35 17.35 0 0 0-4.25 1.35C1.76 9.35 1.03 13.25 1.4 17.1a17.1 17.1 0 0 0 5.2 2.63l1.27-1.75a10.7 10.7 0 0 1-1.98-.95l.49-.38c3.81 1.77 7.95 1.77 11.72 0l.5.38c-.64.38-1.3.7-1.99.95l1.27 1.75a17.03 17.03 0 0 0 5.2-2.63c.44-4.46-.76-8.32-3.54-11.76ZM8.68 14.75c-1.15 0-2.1-1.06-2.1-2.36s.92-2.36 2.1-2.36c1.17 0 2.11 1.07 2.09 2.36 0 1.3-.93 2.36-2.09 2.36Zm6.65 0c-1.15 0-2.1-1.06-2.1-2.36s.92-2.36 2.1-2.36c1.17 0 2.11 1.07 2.09 2.36 0 1.3-.92 2.36-2.09 2.36Z" />
  </svg>
)

const FacebookIcon = ({ className = '' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="M13.75 21v-8h2.78l.42-3.12h-3.2V7.89c0-.9.25-1.52 1.6-1.52h1.71V3.58a22.8 22.8 0 0 0-2.49-.13c-2.46 0-4.14 1.5-4.14 4.26v2.17H7.65V13h2.78v8h3.32Z" />
  </svg>
)

const navLinks = [
  { to: '/', label: 'INICIO', Icon: HomeIcon, SolidIcon: HomeSolidIcon },
  { to: '/tiempos-en-vivo', label: 'TIEMPOS EN VIVO', Icon: StopwatchIcon, SolidIcon: StopwatchIcon, live: true },
  { to: '/resultados', label: 'RESULTADOS', Icon: TrophyIcon, SolidIcon: TrophySolidIcon },
  { to: '/replays', label: 'REPETICIONES', Icon: ArrowDownTrayIcon, SolidIcon: FilmSolidIcon },
  { to: '/pinturas', label: 'PINTURAS', Icon: PaintBrushIcon, SolidIcon: PaintBrushSolidIcon },
  { to: '/campeonatos', label: 'CAMPEONATOS', Icon: FlagIcon, SolidIcon: FlagSolidIcon },
  { to: '/puesta-a-punto', label: 'TALLER', Icon: WrenchScrewdriverIcon, SolidIcon: WrenchScrewdriverSolidIcon },
  { to: '/estadisticas', label: 'ESTADÍSTICAS', Icon: ChartBarIcon, SolidIcon: ChartBarSolidIcon },
  { to: '/proyectos', label: 'PROYECTOS', Icon: RectangleStackIcon, SolidIcon: RectangleStackSolidIcon },
]

// Wrapped está poco tiempo: va resaltado, con otro color y una animación suave.
function WrappedButton({ className = '', labelClassName = '' }) {
  return (
    <NavLink
      to="/wrapped"
      title="Wrapped de CADPO"
      aria-label="Wrapped"
      className={({ isActive }) => `cadpo-wrapped-pill group relative inline-flex shrink-0 items-center overflow-hidden font-racing font-bold uppercase text-white ${isActive ? 'is-active' : ''} ${className}`}
    >
      <SparklesIcon className="cadpo-wrapped-icon relative h-4 w-4 shrink-0" aria-hidden="true" />
      <span className={`relative leading-none ${labelClassName}`}>Wrapped</span>
    </NavLink>
  )
}

const newProjectDurationMs = 10 * 24 * 60 * 60 * 1000
// Una repetición nueva se marca en el menú durante 24 horas.
const newReplayDurationMs = 24 * 60 * 60 * 1000
// Pinturas avisa ÚLTIMO DÍA cuando faltan 24 horas o menos para el cierre de una entrega.
const paintingsLastDayMs = 24 * 60 * 60 * 1000
const confirmedNoticeDurationMs = 24 * 60 * 60 * 1000
const resultsNoticeWindowMs = 30 * 24 * 60 * 60 * 1000
const parseProjectCreatedAt = value => {
  if (!value) return Number.NaN
  const timestamp = new Date(String(value).replace(' ', 'T')).getTime()
  return Number.isFinite(timestamp) ? timestamp : Number.NaN
}

const resourceLinks = [
  {
    href: '/content-manager.zip',
    label: 'Descargar Content Manager',
    shortLabel: 'CONTENT MANAGER',
    Icon: ArrowDownTrayIcon,
    download: true,
    className: 'border-cyan-300/65 bg-cyan-400/15 text-cyan-200 hover:border-cyan-200 hover:bg-cyan-300 hover:text-black hover:shadow-[0_0_24px_rgba(34,211,238,0.28)]',
  },
  {
    href: '/instructivo-instalacion.mp4',
    label: 'Ver instructivo para instalar el mod',
    shortLabel: 'CÓMO INSTALAR',
    Icon: PlayCircleIcon,
    target: '_blank',
    className: 'border-yellow-300/65 bg-yellow-400/15 text-yellow-200 hover:border-yellow-200 hover:bg-yellow-300 hover:text-black hover:shadow-[0_0_24px_rgba(250,204,21,0.28)]',
  },
]

const socialLinks = [
  {
    href: 'https://www.instagram.com/cadpotorneos',
    label: 'Instagram',
    text: 'Seguinos en Instagram',
    shortText: 'Instagram',
    group: 'social',
    Icon: InstagramIcon,
    accent: 'border-fuchsia-400/45 hover:border-fuchsia-300',
    textClassName: 'text-fuchsia-300',
    iconClassName: 'group-hover:rotate-12',
  },
  {
    href: 'https://www.facebook.com/cadpotorneos',
    label: 'Seguir a CADPO en Facebook',
    text: 'Seguinos en Facebook',
    shortText: 'Facebook',
    group: 'social',
    Icon: FacebookIcon,
    accent: 'border-blue-400/45 hover:border-blue-300',
    textClassName: 'text-blue-300',
    iconClassName: 'text-[#1877f2] group-hover:scale-110',
  },
  {
    href: 'https://www.tiktok.com/@cadpotorneos',
    label: 'Seguir a CADPO en TikTok',
    text: 'Seguinos en TikTok',
    shortText: 'TikTok',
    group: 'social',
    Icon: TikTokIcon,
    accent: 'border-cyan-300/45 hover:border-cyan-200',
    textClassName: 'text-cyan-200',
    iconClassName: 'group-hover:-rotate-6 group-hover:scale-110',
  },
  {
    href: 'https://chat.whatsapp.com/ITlGu1bs9B14IDpC4MbHfE',
    label: 'Unirse al grupo de WhatsApp',
    text: 'Comunidad de WhatsApp',
    shortText: 'WhatsApp',
    group: 'community',
    Icon: WhatsAppIcon,
    accent: 'border-emerald-400/45 hover:border-emerald-300',
    textClassName: 'text-emerald-300',
    iconClassName: 'text-[#25d366] group-hover:scale-110',
  },
  {
    href: 'https://discord.gg/cHMuEPT',
    label: 'Unirse a la comunidad de Discord',
    text: 'Comunidad de Discord',
    shortText: 'Discord',
    group: 'community',
    Icon: DiscordIcon,
    accent: 'border-indigo-400/45 hover:border-indigo-300',
    textClassName: 'text-indigo-300',
    iconClassName: 'text-[#5865f2] group-hover:-rotate-6 group-hover:scale-110',
  },
]

function SocialCarousel({ links }) {
  const carouselLinks = [...links, links[0]]

  return (
    <div className="social-carousel h-10 w-[5.75rem] overflow-hidden rounded-lg border border-white/10 bg-black shadow-racing min-[375px]:w-[6.5rem] sm:w-[10rem] md:w-[12rem] lg:w-[15rem]" aria-label="Redes de CADPO">
      <div className={links.length === 3 ? 'social-carousel-track-three' : 'social-carousel-track-two'}>
        {carouselLinks.map(({ href, label, text, shortText, Icon, accent, textClassName, iconClassName }, index) => (
          <a key={`${href}-${index}`} href={href} target="_blank" rel="noreferrer" tabIndex={index === links.length ? -1 : undefined} className={`group flex h-10 w-full items-center justify-center gap-1.5 border-l-2 bg-black/95 px-2 transition-colors hover:bg-racing-card sm:justify-start sm:gap-2.5 sm:px-3 ${accent}`} aria-label={label}>
            <Icon className={`h-5 w-5 shrink-0 transition-transform duration-300 ${iconClassName}`} />
            <span className={`whitespace-nowrap text-[8px] font-bold uppercase tracking-[0.02em] sm:text-[11px] sm:tracking-[0.08em] ${textClassName}`}><span className="sm:hidden">{shortText}</span><span className="hidden sm:inline">{text}</span></span>
          </a>
        ))}
      </div>
    </div>
  )
}

const formatTickerPoints = value => Number(value || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })

function ChampionshipTicker() {
  const [championship, setChampionship] = useState(null)

  useEffect(() => {
    let active = true
    championshipsApi.getLatestActiveStandings()
      .then(({ data }) => {
        if (active) setChampionship(data?.data || null)
      })
      .catch(() => {
        if (active) setChampionship(null)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const tickerVisible = Boolean(championship?.standings?.length)
    document.documentElement.style.setProperty('--cadpo-header-height', `calc(${tickerVisible ? '8.75rem' : '6.5rem'} + var(--cadpo-alert-height, 0rem) + var(--cadpo-wrapped-banner-height, 0rem))`)
    return () => document.documentElement.style.setProperty('--cadpo-header-height', '4rem')
  }, [championship])

  if (!championship?.standings?.length) return null

  const tickerContent = copy => (
    <div key={copy} className="flex shrink-0 items-center gap-5 pr-5" aria-hidden={copy ? 'true' : undefined}>
      <span className="flex items-center gap-2 whitespace-nowrap font-racing text-xs font-bold uppercase tracking-wider text-white sm:text-sm">
        <TrophyIcon className="h-4 w-4 text-yellow-300" />
        Campeonato <span className="text-racing-red">{championship.categoria}</span>
      </span>
      <span className="text-racing-red">•</span>
      <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-widest text-gray-300 sm:text-xs">
        {Number(championship.finalizado) === 1
          ? 'Campeonato finalizado'
          : `${championship.fechas_cumplidas} ${Number(championship.fechas_cumplidas) === 1 ? 'fecha cumplida' : 'fechas cumplidas'}`}
        {Number(championship.provisorio) === 1 ? <span className="ml-2 text-amber-300">Posiciones provisorias</span> : null}
      </span>
      <span className="text-racing-red">•</span>
      {championship.standings.map((standing, index) => (
        <span key={`${copy}-${standing.idpiloto}`} className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-gray-200 sm:text-sm">
          <strong className={`font-racing text-base ${standing.posicion === 1 ? 'text-yellow-300' : standing.posicion === 2 ? 'text-gray-200' : standing.posicion === 3 ? 'text-amber-600' : 'text-racing-red'}`}>{standing.posicion}°</strong>
          {standing.auto_logo ? <img src={standing.auto_logo} alt={`Logo de ${standing.marca || 'la marca'}`} className="h-5 w-7 object-contain" /> : null}
          {Number(standing.campeon) === 1 ? <span className="inline-flex h-[18px] items-center gap-1 border border-yellow-300/55 bg-yellow-400/15 px-1.5 text-yellow-300 shadow-[0_0_10px_rgba(250,204,21,0.18)]"><TrophyIcon className="h-3 w-3"/><strong className="font-racing text-[8px] uppercase leading-none tracking-wider sm:text-[9px]">Campeón</strong></span> : null}
          <span className="font-semibold text-white">{standing.nombre}</span>
          <span className="font-racing font-bold text-yellow-200">{formatTickerPoints(standing.puntos)} pts.</span>
          {index < championship.standings.length - 1 ? <span className="ml-2 text-racing-red">•</span> : null}
        </span>
      ))}
      <span className="mx-8 h-px w-28 shrink-0 bg-gradient-to-r from-transparent via-racing-red/60 to-transparent sm:mx-12 sm:w-40" aria-hidden="true" />
    </div>
  )

  return (
    <div className="championship-ticker overflow-hidden border-t border-racing-border/80 bg-black/95 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.35)]" aria-label={`Top 12 del campeonato ${championship.categoria}`}>
      <div className="championship-ticker-track flex w-max items-center">
        {tickerContent(0)}
        {tickerContent(1)}
      </div>
    </div>
  )
}

function ClubBanner({ servers }) {
  const [activeServerIndex, setActiveServerIndex] = useState(0)

  useEffect(() => {
    if (servers.length <= 1) {
      setActiveServerIndex(0)
      return undefined
    }
    const interval = window.setInterval(() => {
      setActiveServerIndex(current => (current + 1) % servers.length)
    }, 5000)
    return () => window.clearInterval(interval)
  }, [servers.length])

  const server = servers[activeServerIndex] || servers[0]

  return (
    <NavLink to="/club" className="group relative flex min-h-10 w-full items-center justify-center overflow-hidden border-y border-blue-300/40 bg-gradient-to-r from-[#04142b] via-[#0b4d88] to-[#04142b] px-10 py-1 text-center shadow-[inset_0_1px_0_rgba(147,197,253,0.2),0_4px_20px_rgba(2,22,48,0.58)] transition-colors duration-300 hover:via-[#0967ad] sm:px-24 sm:py-2" aria-label="Ingresar a CADPO CLUB, servidor abierto y gratuito">
      <span className="club-checker-strip club-checker-static pointer-events-none absolute inset-y-0 left-0 w-8 opacity-90 sm:w-16"/>
      <span className="club-checker-strip club-checker-static pointer-events-none absolute inset-y-0 right-0 w-8 opacity-90 sm:w-16"/>
      <span className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/4 -skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[650%]"/>
      <span className="relative flex w-full min-w-0 max-w-full items-center justify-center sm:w-auto sm:gap-x-2.5">
        <span className="flex items-center justify-center gap-2">
          <strong className="shrink-0 font-racing text-base font-black uppercase tracking-[0.18em] text-white sm:text-lg sm:tracking-[0.2em]">CADPO CLUB</strong>
          <span className="inline-flex shrink-0 rounded-full border border-emerald-200/70 bg-emerald-400 px-2 py-0.5 text-[7px] font-black uppercase leading-none tracking-wider text-black sm:px-2.5 sm:py-1 sm:text-[9px]">Gratis</span>
        </span>
        <span className="relative hidden h-7 min-w-0 max-w-[1100px] overflow-hidden text-[9px] font-bold uppercase tracking-[0.13em] sm:flex sm:w-auto">
          <span className="flex h-full min-w-0 max-w-full items-center transition-all duration-300 group-hover:-translate-y-full group-hover:opacity-0">
            {server ? <span key={server.id} className="club-server-rotate flex h-full min-w-0 max-w-full items-center justify-center gap-2 text-white">
                <span className="min-w-0 truncate"><span className="text-[#39ff88] drop-shadow-[0_0_7px_rgba(57,255,136,0.5)]">Servidor </span>{server.nombre}</span>
                <span className="shrink-0 text-[#39ff88] drop-shadow-[0_0_7px_rgba(57,255,136,0.5)]">•</span>
                <span className="flex min-w-0 items-center gap-2">{(server.autos || []).slice(0, 6).map(car => <span key={car.id} className="flex min-w-0 items-center gap-1"><img src={car.logo} alt="" className="h-5 w-7 shrink-0 object-contain"/><span className="max-w-28 truncate text-gray-100">{[car.marca, car.modelo].filter(Boolean).join(' ')}</span></span>)}</span>
                <span className="shrink-0 text-[#39ff88] drop-shadow-[0_0_7px_rgba(57,255,136,0.5)]">•</span>
                <span className="flex min-w-0 items-center gap-1.5"><CountryFlag country={server.pais} className="shrink-0 text-sm"/><span className="truncate">{server.circuito}</span></span>
              </span> : <span className="flex h-full items-center justify-center text-white">Contenido disponible próximamente</span>}
          </span>
          <span className="absolute inset-0 hidden translate-y-full items-center justify-center font-black tracking-[0.28em] text-[#39ff88] opacity-0 drop-shadow-[0_0_8px_rgba(57,255,136,0.6)] transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:flex">¡Unite ya!</span>
        </span>
      </span>
    </NavLink>
  )
}

export default function Navbar() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [calendarEvents, setCalendarEvents] = useState([])
  const [calendarLoaded, setCalendarLoaded] = useState(false)
  const [calendarNow, setCalendarNow] = useState(() => Date.now())
  const [projects, setProjects] = useState([])
  const [replays, setReplays] = useState([])
  const [polls, setPolls] = useState([])
  const [paintings, setPaintings] = useState([])
  // Botones que se prenden o apagan desde Administración. Pinturas arranca visible para no parpadear.
  const [siteSettings, setSiteSettings] = useState({ pinturas: true, wrapped: false, taller: false, club: localStorage.getItem('cadpo-club-oculto') !== '1' })
  const [clubServers, setClubServers] = useState([])

  useEffect(() => {
    let active = true

    eventsApi.getAll()
      .then(({ data }) => {
        if (active) setCalendarEvents(data?.data || [])
      })

    projectsApi.getAll()
      .then(({ data }) => {
        if (active) setProjects(data?.data || [])
      })
      .catch(() => {
        if (active) setProjects([])
      })
      .catch(() => {
        if (active) setCalendarEvents([])
      })
      .finally(() => {
        if (active) setCalendarLoaded(true)
      })

    replaysApi.getAll()
      .then(({ data }) => {
        if (active) setReplays(Array.isArray(data?.data) ? data.data : [])
      })
      .catch(() => {
        if (active) setReplays([])
      })

    siteApi.getSettings()
      .then(({ data }) => {
        if (active && data?.data) setSiteSettings(current => ({ ...current, ...data.data }))
        // Se recuerda para que, estando oculto, la franja del CLUB no aparezca un instante al entrar.
        if (data?.data?.club === false) localStorage.setItem('cadpo-club-oculto', '1')
        else localStorage.removeItem('cadpo-club-oculto')
      })
      .catch(() => {})

    pollsApi.getAll()
      .then(({ data }) => {
        if (active) setPolls(data?.data || [])
      })
      .catch(() => {
        if (active) setPolls([])
      })

    templatesApi.getChampionships()
      .then(({ data }) => {
        if (active) setPaintings(data?.data || [])
      })
      .catch(() => {
        if (active) setPaintings([])
      })

    clubApi.get()
      .then(({ data }) => {
        if (!active) return
        const items = Array.isArray(data?.data) ? data.data : data?.data ? [data.data] : []
        setClubServers(items.slice(0, 3))
      })
      .catch(() => {
        if (active) setClubServers([])
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => setCalendarNow(Date.now()), 60_000)
    return () => window.clearInterval(interval)
  }, [])

  // Tiempos en vivo aparece solo cuando alguna categoría con fecha tiene su servidor prendido.
  const runningServers = useRunningServers()
  const showLiveTiming = useMemo(
    () => calendarLoaded && getRunningEvents(getLiveTimingEvents(calendarEvents, new Date(calendarNow)), runningServers, calendarEvents).length > 0,
    [calendarEvents, calendarLoaded, calendarNow, runningServers],
  )

  const visibleNavLinks = useMemo(
    () => navLinks.filter(link => (link.to !== '/tiempos-en-vivo' || showLiveTiming) && (link.to !== '/pinturas' || siteSettings.pinturas) && (link.to !== '/puesta-a-punto' || siteSettings.taller)),
    [showLiveTiming, siteSettings.pinturas, siteSettings.taller],
  )
  // Aviso en Resultados: amarillo cuando terminó el plazo de apelaciones de la última fecha publicada
  // y todavía no se confirmó; verde durante las 24 horas siguientes a la confirmación.
  const resultsNotice = useMemo(() => {
    const latestByChampionship = new Map()
    for (const event of calendarEvents) {
      if (Number(event.resultados_visibles) !== 1) continue
      const date = parseCalendarDate(event.fecha)
      if (!date || date.getTime() > calendarNow || calendarNow - date.getTime() > resultsNoticeWindowMs) continue
      const current = latestByChampionship.get(event.idcampeonato)
      if (!current || Number(event.ronda) > Number(current.ronda)) latestByChampionship.set(event.idcampeonato, event)
    }
    let notice = null
    for (const event of latestByChampionship.values()) {
      if (Number(event.resultados_confirmados) === 1) {
        const confirmedAt = event.confirmados_en ? parseCalendarDate(event.confirmados_en) : null
        const age = confirmedAt ? calendarNow - confirmedAt.getTime() : -1
        if (age >= 0 && age <= confirmedNoticeDurationMs && !notice) notice = 'confirmed'
      } else {
        const deadline = event.limite_apelaciones ? parseCalendarDate(event.limite_apelaciones) : null
        if (deadline && deadline.getTime() <= calendarNow) notice = 'pending'
      }
    }
    return notice
  }, [calendarEvents, calendarNow])
  const hasNewProjects = useMemo(() => projects.some(project => {
    const createdAt = parseProjectCreatedAt(project.creado)
    const age = calendarNow - createdAt
    return age >= 0 && age <= newProjectDurationMs
  }), [calendarNow, projects])
  const hasNewReplays = useMemo(() => replays.some(replay => {
    const age = calendarNow - parseProjectCreatedAt(replay.created_at)
    return age >= 0 && age <= newReplayDurationMs
  }), [calendarNow, replays])
  const paintingsLastDay = useMemo(() => siteSettings.pinturas && paintings.some(({ fecha_cierre }) => {
    const remaining = (parseCalendarDate(fecha_cierre)?.getTime() || 0) - calendarNow
    return remaining > 0 && remaining <= paintingsLastDayMs
  }), [calendarNow, paintings, siteSettings.pinturas])
  const hasActivePoll = useMemo(() => polls.some(poll => {
    const startsAt = new Date(String(poll.fecha_inicio || '').replace(' ', 'T')).getTime()
    const closesAt = new Date(String(poll.fecha_cierre || '').replace(' ', 'T')).getTime()
    return Number.isFinite(startsAt) && Number.isFinite(closesAt)
      && calendarNow >= startsAt && calendarNow <= closesAt
  }), [calendarNow, polls])
  const isCurrent = (to, isActive) => isActive || (to === '/campeonatos' && ['/categorias', '/proximos-campeonatos'].includes(location.pathname))
  const followLinks = socialLinks.filter(link => link.group === 'social')
  const communityLinks = socialLinks.filter(link => link.group === 'community')

  const handleAdminAccess = async event => {
    event.preventDefault()

    const password = window.prompt('Contraseña de administrador')
    if (!password) return

    try {
      const response = await authApi.adminLogin(password)
      localStorage.setItem('cadpo_admin_token', response.data.token)
      localStorage.setItem('cadpo_admin_auth', 'true')
      window.open('/admin', '_blank', 'noopener,noreferrer')
    } catch (err) {
      window.alert(err.response?.data?.error || 'No se pudo iniciar sesión como administrador')
    }
  }

  return (
    <nav className="sticky top-0 z-50 bg-racing-dark/95 backdrop-blur-md border-b border-racing-border">
      <div className="w-full px-3 sm:px-5 lg:px-7 2xl:px-8">
        <div className="relative z-[80] flex h-16 items-center justify-between overflow-visible">
          <div className="flex items-center gap-2">
            <a
              href="/"
              onClick={handleAdminAccess}
              className="flex h-12 w-12 shrink-0 items-center justify-center transition-transform duration-300 hover:scale-105 sm:h-14 sm:w-20"
              aria-label="Acceso administrador"
            >
              <img
                src="/logo.png"
                alt="Logo CADPO"
                className="h-full w-full object-contain"
                onError={event => { event.currentTarget.style.display = 'none' }}
              />
            </a>

            <div className="flex items-center gap-1 sm:gap-2">
              <SocialCarousel links={followLinks} />
              <SocialCarousel links={communityLinks} />
            </div>
          </div>

          <div className="cadpo-primary-nav ml-3 hidden min-w-0 flex-1 items-center justify-end gap-1 overflow-visible xl:flex min-[1920px]:ml-6 min-[1920px]:gap-2">
            {visibleNavLinks.map(({ to, label, SolidIcon, live }, index) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                title={label}
                style={{ '--nav-delay': `${index * 45}ms` }}
                onClick={event => {
                  if (to === '/') {
                    event.preventDefault()
                    window.location.assign('/')
                  }
                }}
                className={({ isActive }) =>
                  `cadpo-nav-button cadpo-nav-pill group relative inline-flex h-10 w-10 items-center justify-center whitespace-nowrap px-0 font-display text-[13px] font-semibold uppercase tracking-[0.05em] min-[1920px]:w-auto min-[1920px]:gap-1 min-[1920px]:pl-2 min-[1920px]:pr-3 ${isCurrent(to, isActive) ? 'is-active text-white' : 'text-gray-300 hover:text-white'} ${to === '/pinturas' && paintingsLastDay ? 'z-10' : ''}`
                }
              >
                <span className="cadpo-nav-icon relative flex h-6 w-6 shrink-0 items-center justify-center">
                  <SolidIcon className="h-[18px] w-[18px] text-racing-red" />
                  {live || (to === '/resultados' && resultsNotice) ? <span className="absolute -right-0.5 -top-0.5 flex h-2 w-2" aria-hidden="true"><span className={`absolute inset-0 animate-ping rounded-full ${!live && resultsNotice === 'pending' ? 'bg-yellow-300/70' : 'bg-emerald-400/70'}`} /><span className={`relative h-2 w-2 rounded-full ${!live && resultsNotice === 'pending' ? 'bg-yellow-300' : 'bg-emerald-400'}`} /></span> : null}
                </span>
                <span className="hidden leading-none min-[1920px]:inline">{label}</span>
                <span className="cadpo-nav-tooltip pointer-events-none absolute left-1/2 top-[calc(100%+0.3rem)] z-[100] -translate-x-1/2 translate-y-1 whitespace-nowrap rounded border border-racing-border bg-black/95 px-2.5 py-1.5 text-[9px] font-bold leading-tight tracking-wider text-white opacity-0 shadow-xl transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 min-[1920px]:hidden">{label}</span>
                {to === '/pinturas' && paintingsLastDay ? <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-cyan-100/80 bg-cyan-300 px-1.5 py-0.5 text-[9px] min-[1920px]:text-[10px] font-black leading-none tracking-wide text-black shadow-[0_0_9px_rgba(103,232,249,0.7)]">ÚLTIMO DÍA</span> : null}
                {to === '/proyectos' && hasNewProjects ? <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border border-red-300/70 bg-red-600 font-black leading-none tracking-wide text-white shadow-[0_0_9px_rgba(220,38,38,0.7)] min-[1920px]:-right-2 min-[1920px]:-top-2 min-[1920px]:h-auto min-[1920px]:w-auto min-[1920px]:px-1.5 min-[1920px]:py-0.5 min-[1920px]:text-[8px]"><span className="hidden min-[1920px]:inline">NUEVO</span></span> : null}
                {to === '/replays' && hasNewReplays ? <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border border-red-300/70 bg-red-600 font-black leading-none tracking-wide text-white shadow-[0_0_9px_rgba(220,38,38,0.7)] min-[1920px]:-right-2 min-[1920px]:-top-2 min-[1920px]:h-auto min-[1920px]:w-auto min-[1920px]:px-1.5 min-[1920px]:py-0.5 min-[1920px]:text-[8px]"><span className="hidden min-[1920px]:inline">NUEVO</span></span> : null}
                {to === '/campeonatos' && hasActivePoll ? <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border border-red-300/70 bg-red-600 font-black leading-none tracking-wide text-white shadow-[0_0_9px_rgba(220,38,38,0.7)] min-[1920px]:-right-2 min-[1920px]:-top-2 min-[1920px]:h-auto min-[1920px]:w-auto min-[1920px]:px-1.5 min-[1920px]:py-0.5 min-[1920px]:text-[8px]"><span className="hidden min-[1920px]:inline">NUEVO</span></span> : null}
              </NavLink>
            ))}
            <div className="ml-1 flex items-center gap-1 border-l border-white/15 pl-2 min-[1920px]:gap-2 min-[1920px]:pl-3">
              {siteSettings.wrapped ? (
                <WrappedButton
                  className="is-square h-9 w-9 justify-center whitespace-nowrap px-2.5 text-[10px] tracking-wide min-[2200px]:justify-start min-[2200px]:hover:w-24"
                  labelClassName="hidden max-w-0 overflow-hidden opacity-0 transition-all duration-300 min-[2200px]:block min-[2200px]:group-hover:ml-1 min-[2200px]:group-hover:max-w-32 min-[2200px]:group-hover:opacity-100"
                />
              ) : null}
              {resourceLinks.map(({ href, label, shortLabel, Icon, download, target, className }) => (
                <a
                  key={href}
                  href={href}
                  download={download || undefined}
                  target={target}
                  rel={target ? 'noreferrer' : undefined}
                  className={`group inline-flex h-9 w-9 items-center justify-center overflow-hidden whitespace-nowrap rounded-md border px-2.5 font-racing text-[10px] font-bold tracking-wide transition-[width,transform,background-color,border-color] duration-300 hover:-translate-y-0.5 min-[2200px]:justify-start min-[2200px]:hover:w-40 ${className}`}
                  aria-label={label}
                  title={label}
                >
                  <Icon className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                  <span className="hidden max-w-0 overflow-hidden opacity-0 transition-all duration-300 min-[2200px]:block min-[2200px]:group-hover:ml-1 min-[2200px]:group-hover:max-w-32 min-[2200px]:group-hover:opacity-100">{shortLabel}</span>
                </a>
              ))}
            </div>
          </div>

          {siteSettings.wrapped ? <WrappedButton className="ml-auto mr-1 h-9 gap-1.5 tracking-[0.12em] justify-center px-3.5 text-[11px] xl:hidden" labelClassName="hidden sm:inline" /> : null}
          <button
            className="relative shrink-0 rounded-lg p-2 text-gray-400 transition-colors hover:bg-racing-card hover:text-white xl:hidden"
            onClick={() => setOpen(!open)}
            aria-label="Abrir menú"
          >
            {open ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
            {!open && paintingsLastDay ? <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-cyan-100/80 bg-cyan-300" aria-hidden="true" /> : null}
          </button>
        </div>
      </div>

      {location.pathname === '/' ? (
        <>
          <WrappedBanner settings={siteSettings} />
          <ComplaintBanner />
          {siteSettings.club ? <ClubBanner servers={clubServers} /> : null}
          <ChampionshipTicker />
        </>
      ) : null}

      {open && (
        <div className="animate-fade-in border-t border-racing-border bg-racing-gray xl:hidden">
          <div className="max-h-[calc(100vh-4rem)] overflow-y-auto px-4 py-3 space-y-1">
            {visibleNavLinks.map(({ to, label, SolidIcon, live }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={event => {
                  setOpen(false)
                  if (to === '/') {
                    event.preventDefault()
                    window.location.assign('/')
                  }
                }}
                className={({ isActive }) =>
                  `relative flex w-full items-center gap-3 overflow-hidden px-4 py-2.5 rounded-lg font-racing text-sm font-medium tracking-wide transition-all duration-200 ${
                    isCurrent(to, isActive)
                      ? 'text-racing-red bg-racing-card border border-racing-red/35'
                      : 'text-gray-300 hover:text-white hover:bg-racing-card border border-transparent'
                  }`
                }
              >
                <SolidIcon className="h-5 w-5 shrink-0 text-racing-red" />
                <span>{label}</span>
                {live || (to === '/resultados' && resultsNotice) ? <span className="relative ml-auto flex h-2 w-2" aria-hidden="true"><span className={`absolute h-2 w-2 animate-ping rounded-full ${!live && resultsNotice === 'pending' ? 'bg-yellow-300/70' : 'bg-emerald-400/70'}`} /><span className={`relative h-2 w-2 rounded-full ${!live && resultsNotice === 'pending' ? 'bg-yellow-300' : 'bg-emerald-400'}`} /></span> : null}
                {to === '/pinturas' && paintingsLastDay ? <span className="ml-auto rounded-full border border-cyan-100/80 bg-cyan-300 px-2 py-1 text-[9px] font-black leading-none tracking-wide text-black shadow-[0_0_12px_rgba(103,232,249,0.65)]">ÚLTIMO DÍA</span> : null}
                {to === '/proyectos' && hasNewProjects ? <span className="ml-auto rounded-full border border-red-300/70 bg-red-600 px-2 py-1 text-[9px] font-black leading-none tracking-wide text-white shadow-[0_0_12px_rgba(220,38,38,0.65)]">NUEVO</span> : null}
                {to === '/replays' && hasNewReplays ? <span className="ml-auto rounded-full border border-red-300/70 bg-red-600 px-2 py-1 text-[9px] font-black leading-none tracking-wide text-white shadow-[0_0_12px_rgba(220,38,38,0.65)]">NUEVO</span> : null}
                {to === '/campeonatos' && hasActivePoll ? <span className="ml-auto rounded-full border border-red-300/70 bg-red-600 px-2 py-1 text-[9px] font-black leading-none tracking-wide text-white shadow-[0_0_12px_rgba(220,38,38,0.65)]">NUEVO</span> : null}
              </NavLink>
            ))}

            <div className="grid grid-cols-1 gap-2 border-t border-racing-border pt-3 min-[420px]:grid-cols-2">
              {resourceLinks.map(({ href, label, shortLabel, Icon, download, target, className }) => (
                <a
                  key={href}
                  href={href}
                  download={download || undefined}
                  target={target}
                  rel={target ? 'noreferrer' : undefined}
                  onClick={() => setOpen(false)}
                  className={`group flex min-h-12 items-center justify-center gap-2 rounded-lg border px-3 font-racing text-xs font-bold tracking-wide transition-all duration-300 active:scale-[0.98] ${className}`}
                  aria-label={label}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {shortLabel}
                </a>
              ))}
            </div>

          </div>
        </div>
      )}
    </nav>
  )
}
