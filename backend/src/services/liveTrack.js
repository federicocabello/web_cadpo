// Posición en vivo de los autos: escucha la transmisión del Server Manager y guarda los últimos segundos.
// Hay una sola conexión por servidor, sin importar cuántas personas estén mirando, y se cierra si nadie mira.
const LIVE_TIMING_HOST = process.env.LIVE_TIMING_HOST || 'rh.servegame.com';
const IDLE_MS = 60000;
const HISTORY_MS = 4000;
const CAR_TIMEOUT_MS = 8000;
const SILENCE_MS = 120000;
const STALE_MS = 150000; // sin noticias del servidor, la lista de conectados ya no es confiable
const RECONNECT_MS = 3000;
const REFRESH_MS = 15000;
const EVENTS = { NEW_SESSION: 50, NEW_CONNECTION: 51, CONNECTION_CLOSED: 52, CAR_UPDATE: 53, STATUS: 200 };

const feeds = new Map();

const isAdminName = name => /^admin( cadpo)?$/i.test(String(name || '').trim().replace(/\s+/g, ' '));
const toDriver = info => ({ name: String(info.DriverName || ''), initials: String(info.DriverInitials || '').slice(0, 3) });

const readStatus = (feed, status) => {
  const session = status.SessionInfo || {};
  const map = status.TrackMapData || {};
  feed.track = String(session.Track || '');
  feed.config = String(session.TrackConfig || '');
  feed.map = Number(map.scale_factor) > 0 && Number(map.width) > 0 ? {
    width: Number(map.width), height: Number(map.height), scale: Number(map.scale_factor),
    padding: Number(map.padding) || 0, offsetX: Number(map.offset_x) || 0, offsetZ: Number(map.offset_y) || 0,
  } : null;
  feed.drivers = new Map(Object.values(status.ConnectedDrivers?.Drivers || {})
    .filter(driver => driver?.CarInfo)
    .map(driver => [Number(driver.CarInfo.CarID), toDriver(driver.CarInfo)]));
};

const readCar = (feed, car) => {
  const now = Date.now();
  const id = Number(car.CarID);
  const values = [car.Pos?.X, car.Pos?.Z, car.Velocity?.X, car.Velocity?.Y, car.Velocity?.Z].map(Number);
  if (!Number.isInteger(id) || !values.every(Number.isFinite)) return;
  const [x, z, vx, vy, vz] = values;
  const samples = (feed.cars.get(id)?.samples || []).filter(sample => sample[0] > now - HISTORY_MS);
  samples.push([now, Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(Math.hypot(vx, vy, vz) * 3.6)]);
  feed.cars.set(id, { samples, pits: Boolean(car.IsInPits) });
  // Un auto sin piloto conocido: se pide la lista completa reconectando, como mucho cada 15 segundos.
  if (!feed.drivers.has(id) && now - feed.connectedAt > REFRESH_MS) feed.socket?.close();
};

const readMessage = (feed, text) => {
  const { EventType: type, Message: message } = JSON.parse(text);
  if (!message) return;
  if (type === EVENTS.STATUS) readStatus(feed, message);
  else if (type === EVENTS.CAR_UPDATE) readCar(feed, message);
  else if (type === EVENTS.NEW_CONNECTION && message.DriverName) feed.drivers.set(Number(message.CarID), toDriver(message));
  else if (type === EVENTS.CONNECTION_CLOSED) { feed.drivers.delete(Number(message.CarID)); feed.cars.delete(Number(message.CarID)); }
  else if (type === EVENTS.NEW_SESSION && (message.Track !== feed.track || String(message.TrackConfig || '') !== feed.config)) {
    // Cambió la pista: hasta recibir el mapa nuevo no hay dónde ubicar los autos.
    feed.map = null; feed.cars.clear(); feed.socket?.close();
  }
};

const connect = feed => {
  const socket = new WebSocket(feed.url);
  feed.socket = socket;
  feed.connectedAt = Date.now();
  feed.lastMessage = Date.now();
  socket.onmessage = event => {
    if (feed.socket !== socket) return;
    feed.lastMessage = Date.now();
    feed.heardAt = feed.lastMessage;
    try { readMessage(feed, event.data); } catch { /* mensaje que no interesa */ }
  };
  socket.onerror = () => {};
  socket.onclose = () => {
    if (feed.socket !== socket) return;
    feed.socket = null;
    feed.retry = setTimeout(() => { if (feeds.get(feed.url) === feed) connect(feed); }, RECONNECT_MS);
    feed.retry.unref();
  };
};

const closeFeed = feed => {
  feeds.delete(feed.url);
  clearInterval(feed.watch);
  clearTimeout(feed.retry);
  const { socket } = feed;
  feed.socket = null;
  socket?.close();
};

const openFeed = url => {
  const feed = { url, socket: null, map: null, track: '', config: '', drivers: new Map(), cars: new Map(), heardAt: 0, lastRequest: Date.now() };
  feed.watch = setInterval(() => {
    if (Date.now() - feed.lastRequest > IDLE_MS) closeFeed(feed);
    else if (feed.socket && Date.now() - feed.lastMessage > SILENCE_MS) feed.socket.close();
  }, 10000);
  feed.watch.unref();
  feeds.set(url, feed);
  connect(feed);
  return feed;
};

const getFeed = (port, server) => {
  if (typeof WebSocket === 'undefined') return null; // Node 21 o anterior
  const url = `ws://${LIVE_TIMING_HOST}:${port}/api/race-control?server=${server}`;
  const feed = feeds.get(url) || openFeed(url);
  feed.lastRequest = Date.now();
  return feed;
};

const getLiveCars = (port, server) => {
  const feed = getFeed(port, server);
  const now = Date.now();
  if (!feed?.map) return { now, map: null, cars: [], pits: [] };
  const cars = [];
  const pits = []; // conectados que no están en pista; sin posición conocida, `samples` va vacío
  feed.drivers.forEach((driver, id) => {
    if (!driver.name || isAdminName(driver.name)) return;
    const car = feed.cars.get(id);
    if (car && !car.pits && now - car.samples.at(-1)[0] < CAR_TIMEOUT_MS) cars.push({ id, ...driver, samples: car.samples });
    else if (now - feed.heardAt < STALE_MS) pits.push({ id, ...driver, samples: car?.pits ? car.samples : [] });
  });
  return {
    now,
    map: { ...feed.map, key: `${feed.track}/${feed.config}` },
    cars,
    pits,
  };
};

const images = new Map();
const MAX_IMAGES = 10;

// Imagen del mapa que usa el servidor, para ubicar los autos en circuitos sin recorrido cargado.
const getMapImage = async (port, server) => {
  const feed = getFeed(port, server);
  const path = [feed?.track, feed?.config].filter(Boolean);
  if (!feed?.map || !path.length || !path.every(part => /^[\w.-]+$/.test(part) && !part.includes('..'))) return null;
  const url = `http://${LIVE_TIMING_HOST}:${port}/content/tracks/${path.join('/')}/map.png`;
  if (!images.has(url)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok || !/^image\/png/.test(response.headers.get('content-type') || '')) return null;
    if (images.size >= MAX_IMAGES) images.delete(images.keys().next().value);
    images.set(url, Buffer.from(await response.arrayBuffer()));
  }
  return images.get(url);
};

module.exports = { getLiveCars, getMapImage };
