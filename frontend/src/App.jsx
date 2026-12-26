import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Routes, Route, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import AyrtonChat from './components/AyrtonChat'
import SeoManager from './components/SeoManager'
import Home from './pages/Home'
import Events from './pages/Events'
import ChampionshipTabs from './components/ChampionshipTabs'
import Championships from './pages/Championships'
import Registration from './pages/Registration'
import Categories from './pages/Categories'
import LiveTiming from './pages/LiveTiming'
import Results from './pages/Results'
import Statistics from './pages/Statistics'
import Replays from './pages/Replays'
import Templates from './pages/Templates'
import Wrapped from './pages/Wrapped'
import Complaints from './pages/Complaints'
import Projects from './pages/Projects'
import Club from './pages/Club'
import SetupGuide from './pages/SetupGuide'
import Privacy from './pages/Privacy'
import { healthApi } from './services/api'

const Admin = lazy(() => import('./pages/Admin'))
// Prueba de manejo: está en desarrollo, así que no entra en la web compilada.
const Manejo = import.meta.env.DEV ? lazy(() => import('./manejo/Manejo')) : null

function MaintenanceScreen() {
  return (
    <div className="min-h-screen bg-racing-dark text-white flex items-center justify-center px-4">
      <div className="max-w-xl text-center border border-racing-red/30 bg-racing-card rounded-lg p-8 shadow-racing">
        <img
          src="/logo.png"
          alt="Logo CADPO"
          className="h-20 w-20 object-contain mx-auto mb-6"
          onError={event => { event.currentTarget.style.display = 'none' }}
        />
        <p className="text-racing-red text-xs uppercase tracking-widest font-semibold mb-3">
          Mantenimiento
        </p>
        <h1 className="font-racing text-4xl font-bold mb-4">
          Sitio no disponible
        </h1>
        <p className="text-gray-300 leading-relaxed">
          La página de CADPO está en mantenimiento y no disponible. Estamos revisando la conexión con la base de datos.
        </p>
      </div>
    </div>
  )
}

function App() {
  const location = useLocation()
  const [status, setStatus] = useState('checking')
  const isAdminView = location.pathname.startsWith('/admin')

  useEffect(() => {
    const checkAvailability = async () => {
      try {
        const res = await healthApi.check()
        setStatus(res.data?.available ? 'available' : 'maintenance')
      } catch (err) {
        console.error('Health check error:', err)
        setStatus('maintenance')
      }
    }

    checkAvailability()
  }, [])

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-racing-dark text-white flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-racing-red border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (status === 'maintenance') {
    return <MaintenanceScreen />
  }

  return (
    <div className="min-h-screen bg-racing-dark text-white flex flex-col">
      <SeoManager pathname={location.pathname} />
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/eventos" element={<Events />} />
          <Route path="/proximas-fechas" element={<Events />} />
          <Route path="/campeonatos" element={<><ChampionshipTabs /><Championships /></>} />
          <Route path="/proximos-campeonatos" element={<><ChampionshipTabs /><Championships initialStatus="upcoming" /></>} />
          <Route path="/tiempos-en-vivo" element={<LiveTiming />} />
          <Route path="/resultados" element={<Results />} />
          <Route path="/estadisticas" element={<Statistics />} />
          <Route path="/replays" element={<Replays />} />
          <Route path="/pinturas" element={<Templates />} />
          <Route path="/wrapped" element={<Wrapped />} />
          <Route path="/plantillas" element={<Navigate to="/pinturas" replace />} />
          <Route path="/denuncias" element={<Complaints />} />
          <Route path="/proyectos" element={<Projects />} />
          <Route path="/club" element={<Club />} />
          <Route path="/puesta-a-punto" element={<SetupGuide />} />
          {Manejo ? <Route path="/prueba-de-manejo" element={<Suspense fallback={null}><Manejo /></Suspense>} /> : null}
          <Route path="/inscripcion" element={<Registration />} />
          <Route path="/categorias" element={<><ChampionshipTabs /><Categories /></>} />
          <Route path="/privacidad" element={<Privacy />} />
          <Route
            path="/admin"
            element={(
              <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-racing-red border-t-transparent" /></div>}>
                <Admin />
              </Suspense>
            )}
          />
        </Routes>
      </main>
      {!isAdminView && location.pathname !== '/prueba-de-manejo' ? <AyrtonChat /> : null}
      {!isAdminView ? <Footer /> : null}
    </div>
  )
}

export default App
