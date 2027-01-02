import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

api.interceptors.request.use(config => {
  const adminToken = typeof localStorage !== 'undefined' ? localStorage.getItem('cadpo_admin_token') : '';
  if (adminToken) config.headers.Authorization = `Bearer ${adminToken}`;

  if (typeof localStorage !== 'undefined') {
    try {
      let voterId = localStorage.getItem('cadpo_voter_id');
      if (!voterId) {
        voterId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem('cadpo_voter_id', voterId);
      }
      config.headers['X-CADPO-Voter-ID'] = voterId;
    } catch {
      // La votación mantiene la validación por IP si el navegador bloquea el almacenamiento local.
    }
  }

  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    const message = error.response?.data?.error || error.message || 'Error de red';
    console.error('API Error:', message);
    return Promise.reject(error);
  }
);

export const healthApi = {
  check: () => api.get('/health', { validateStatus: () => true }),
};

export const authApi = {
  adminLogin: password => api.post('/auth/admin-login', { password }),
};

export const ayrtonApi = {
  getStatus: () => api.get('/ayrton/status'),
  chat: (message, history = [], sessionId = '') => api.post('/ayrton/chat', { message, history, sessionId }, { timeout: 90000 }),
  getAdminKnowledge: () => api.get('/ayrton/admin/knowledge'),
  getAdminMessages: (limit = 40) => api.get('/ayrton/admin/messages', { params: { limit } }),
  getAdminUsage: () => api.get('/ayrton/admin/usage'),
  createKnowledge: data => api.post('/ayrton/admin/knowledge', data),
  updateKnowledge: (id, data) => api.put(`/ayrton/admin/knowledge/${id}`, data),
  removeKnowledge: id => api.delete(`/ayrton/admin/knowledge/${id}`),
};

export const eventsApi = {
  getAll: params => api.get('/events', { params }),
  getUpcoming: () => api.get('/events/proximas'),
  create: data => api.post('/events', data),
  createBatch: events => api.post('/events/batch', { events }),
  update: (idcampeonato, ronda, data) => api.put(`/events/${idcampeonato}/${ronda}`, data),
  updateMultipliers: (idcampeonato, ronda, data) => api.patch(`/events/${idcampeonato}/${ronda}/multipliers`, data),
  updateRaceLaps: (idcampeonato, ronda, data) => api.patch(`/events/${idcampeonato}/${ronda}/laps`, data),
  updateResultsVisibility: (idcampeonato, ronda, visible) => api.patch(`/events/${idcampeonato}/${ronda}/results-visibility`, { visible }),
  updateAppealDeadline: (idcampeonato, ronda, limite_apelaciones) => api.patch(`/events/${idcampeonato}/${ronda}/appeal-deadline`, { limite_apelaciones }),
  updateResultsConfirmation: (idcampeonato, ronda, confirmed) => api.patch(`/events/${idcampeonato}/${ronda}/results-confirmation`, { confirmed }),
  updateResultNotes: (idcampeonato, ronda, notes) => api.patch(`/events/${idcampeonato}/${ronda}/result-notes`, { notes }),
  remove: (idcampeonato, ronda) => api.delete(`/events/${idcampeonato}/${ronda}`),
  getBanners: (idcampeonato, ronda) => api.get(`/events/${idcampeonato}/${ronda}/banners`),
  uploadBanners: (idcampeonato, ronda, data) => api.post(`/events/${idcampeonato}/${ronda}/banners`, data, { timeout: 120000 }),
  removeBanner: (idcampeonato, ronda, filename) => api.delete(`/events/${idcampeonato}/${ronda}/banners/${encodeURIComponent(filename)}`),
};

export const championshipsApi = {
  getAll: params => api.get('/championships', { params }),
  getLatestActiveStandings: () => api.get('/championships/latest-active-standings'),
  getById: id => api.get(`/championships/${id}`),
  getStandings: id => api.get(`/championships/${id}/standings`),
  getCalendar: id => api.get(`/championships/${id}/calendario`),
  getPrizes: id => api.get(`/championships/${id}/premios`),
  savePrizes: (id, premios) => api.put(`/championships/${id}/premios`, { premios }),
  getScoring: id => api.get(`/championships/${id}/puntajes`),
  saveScoring: (id, puntajes) => api.put(`/championships/${id}/puntajes`, { puntajes }),
  getDebutBallasts: id => api.get(`/championships/${id}/lastres-debut`),
  saveDebutBallasts: (id, lastres) => api.put(`/championships/${id}/lastres-debut`, { lastres }),
  getWarnings: id => api.get(`/championships/${id}/apercibimientos`),
  saveWarnings: (id, niveles) => api.put(`/championships/${id}/apercibimientos`, { niveles }),
  setWarningFulfillment: (id, idpiloto, cantidad, cumplida) => api.put(`/championships/${id}/apercibimientos/cumplimiento`, { idpiloto, cantidad, cumplida }),
  setHomeVisibility: (id, visible) => api.patch(`/championships/${id}/inicio`, { visible }),
  setDriverExclusion: (id, idpiloto, excluido) => api.put(`/championships/${id}/excluidos/${idpiloto}`, { excluido }),
  getQualifyingBans: id => api.get(`/championships/${id}/sanciones-clasificacion`),
  saveQualifyingBans: (id, sanciones) => api.put(`/championships/${id}/sanciones-clasificacion`, { sanciones }),
  getEnrolled: id => api.get(`/championships/${id}/inscriptos`),
  create: data => api.post('/championships', data, { timeout: 180000 }),
  update: (id, data) => api.put(`/championships/${id}`, data, { timeout: 180000 }),
  remove: id => api.delete(`/championships/${id}`),
};

export const registrationsApi = {
  getAll: params => api.get('/registrations', { params }),
  create: data => api.post('/registrations', data),
  updateBulk: changes => api.put('/registrations/bulk', { changes }),
  updatePayment: (idcampeonato, idpiloto, pago) =>
    api.patch(`/registrations/${idcampeonato}/${idpiloto}/payment`, { pago }),
  remove: (idcampeonato, idpiloto) => api.delete(`/registrations/${idcampeonato}/${idpiloto}`),
};

export const driversApi = {
  getAll: () => api.get('/drivers'),
  getById: id => api.get(`/drivers/${id}`),
  create: data => api.post('/drivers', data),
  update: (id, data) => api.put(`/drivers/${id}`, data),
  remove: id => api.delete(`/drivers/${id}`),
};

export const carsApi = {
  getAll: () => api.get('/cars'),
  getById: id => api.get(`/cars/${id}`),
  create: data => api.post('/cars', data),
  update: (id, data) => api.put(`/cars/${id}`, data),
  remove: id => api.delete(`/cars/${id}`),
  uploadPhoto: (id, file) => {
    const data = new FormData();
    data.append('foto', file);
    return api.put(`/cars/${id}/photo`, data);
  },
  removePhoto: id => api.delete(`/cars/${id}/photo`),
};

export const carBrandsApi = {
  getAll: () => api.get('/car-brands'),
  create: data => api.post('/car-brands', data),
  update: (id, data) => api.put(`/car-brands/${id}`, data),
  remove: id => api.delete(`/car-brands/${id}`),
};

export const categoriesApi = {
  getAll: () => api.get('/categories'),
  getById: id => api.get(`/categories/${id}`),
  getGallery: id => api.get(`/categories/${id}/gallery`),
  uploadGalleryImages: (id, championshipId, data) => api.post(`/categories/${id}/gallery/${championshipId}`, data, { timeout: 60000 }),
  removeGalleryImage: (id, championshipId, filename, source) => api.delete(`/categories/${id}/gallery/${championshipId}/${encodeURIComponent(filename)}`, { params: { source } }),
  create: data => api.post('/categories', data),
  update: (id, data) => api.put(`/categories/${id}`, data),
  remove: id => api.delete(`/categories/${id}`),
};

export const circuitsApi = {
  getAll: () => api.get('/circuits'),
  getById: id => api.get(`/circuits/${id}`),
  create: data => api.post('/circuits', data),
  update: (id, data) => api.put(`/circuits/${id}`, data),
  createNote: (id, data) => api.post(`/circuits/${id}/notas`, data),
  updateNote: (id, noteId, data) => api.put(`/circuits/${id}/notas/${noteId}`, data),
  reorderNotes: (id, noteIds) => api.put(`/circuits/${id}/notas/orden`, { noteIds }),
  reuseNotes: (id, noteIds) => api.post(`/circuits/${id}/notas/reutilizar`, { noteIds }),
  removeNote: (id, noteId) => api.delete(`/circuits/${id}/notas/${noteId}`),
  getLayout: id => api.get(`/circuits/${id}/recorrido`, { timeout: 8000 }),
  saveLayout: (id, data) => api.put(`/circuits/${id}/recorrido`, data),
  removeLayout: id => api.delete(`/circuits/${id}/recorrido`),
  removeNoteImage: (id, noteId, imageId) => api.delete(`/circuits/${id}/notas/${noteId}/imagenes/${imageId}`),
  remove: id => api.delete(`/circuits/${id}`),
};

export const mediaApi = {
  getChampionshipImages: params => api.get('/media/championship-images', { params }),
  getRegistrationImages: params => api.get('/media/registration-images', { params }),
};

export const importerApi = {
  importDrivers: drivers => api.post('/importer/drivers', { drivers }, { timeout: 60000 }),
  importRegistrations: (idcampeonato, registrations) => api.post('/importer/registrations', { idcampeonato, registrations }, { timeout: 60000 }),
};

export const resultsApi = {
  getAll: params => api.get('/results', { params }),
  getServerSessions: params => api.get('/results/servidor', { params, timeout: 120000 }),
  getAppeals: params => api.get('/results/appeals', { params }),
  getPracticeSanctions: params => api.get('/results/sanciones-entrenamiento', { params }),
  createPracticeSanction: data => api.post('/results/sanciones-entrenamiento', data),
  updatePracticeSanction: (id, data) => api.put(`/results/sanciones-entrenamiento/${id}`, data),
  removePracticeSanction: id => api.delete(`/results/sanciones-entrenamiento/${id}`),
  createAppeal: (data, onUploadProgress) => api.post('/results/appeals', data, { timeout: 0, onUploadProgress }),
  updateAppeal: (id, data, onUploadProgress) => api.put(`/results/appeals/${id}`, data, { timeout: 0, onUploadProgress }),
  updateAppealStatus: (id, estado) => api.patch(`/results/appeals/${id}/status`, { estado }),
  removeAppeal: id => api.delete(`/results/appeals/${id}`),
  create: data => api.post('/results', data),
  saveBulk: changes => api.post('/results/bulk', { changes }, { timeout: 60000 }),
  update: (id, data) => api.put(`/results/${id}`, data),
  remove: id => api.delete(`/results/${id}`),
};

export const replaysApi = {
  getAll: params => api.get('/replays', { params }),
  upload: (data, onUploadProgress) => api.post('/replays', data, { timeout: 0, onUploadProgress }),
  initUpload: data => api.post('/replays/upload/init', data, { timeout: 30000 }),
  uploadChunk: (uploadId, data, onUploadProgress) => api.post(`/replays/upload/${uploadId}/chunk`, data, { timeout: 0, onUploadProgress }),
  completeUpload: uploadId => api.post(`/replays/upload/${uploadId}/complete`, {}, { timeout: 120000 }),
  remove: id => api.delete(`/replays/${id}`),
};

export const championshipFilesApi = {
  counts: () => api.get('/championship-files/counts'),
  list: id => api.get(`/championship-files/${id}`),
  initUpload: (id, data) => api.post(`/championship-files/${id}/upload/init`, data, { timeout: 30000 }),
  uploadChunk: (id, uploadId, data, onUploadProgress) => api.post(`/championship-files/${id}/upload/${uploadId}/chunk`, data, { timeout: 0, onUploadProgress }),
  completeUpload: (id, uploadId) => api.post(`/championship-files/${id}/upload/${uploadId}/complete`, {}, { timeout: 300000 }),
  link: (id, fileId) => api.post(`/championship-files/${id}/${fileId}/link`),
  remove: (id, fileId) => api.delete(`/championship-files/${id}/${fileId}`),
};

export const templatesApi = {
  getAll: params => api.get('/templates', { params }),
  getChampionships: () => api.get('/templates/championships'),
  getAdminChampionships: () => api.get('/templates/championships/admin'),
  setPaintingsVisible: (idcampeonato, visible) => api.patch(`/templates/championships/${idcampeonato}/paintings-visible`, { visible }),
  getEnrolledDrivers: idcampeonato => api.get(`/templates/championships/${idcampeonato}/drivers`),
  getSubmittedPaintings: (idcampeonato, idpiloto) => api.get(`/templates/championships/${idcampeonato}/paintings/${idpiloto}`),
  uploadPaintings: (data, onUploadProgress) => api.post('/templates/paintings', data, { timeout: 0, onUploadProgress }),
  getAdminPaintings: params => api.get('/templates/paintings/admin', { params }),
  downloadPilotPaintings: (idcampeonato, idpiloto) => api.get(`/templates/paintings/admin/${idcampeonato}/${idpiloto}/download`, { responseType: 'blob', timeout: 0 }),
  setPaintingsDeadline: (idcampeonato, fecha_cierre) => api.patch(`/templates/championships/${idcampeonato}/paintings-enabled`, { fecha_cierre }),
  downloadPainting: id => api.get(`/templates/paintings/${id}/download`, { responseType: 'blob', timeout: 0 }),
  removePainting: id => api.delete(`/templates/paintings/${id}`),
  upload: (data, onUploadProgress) => api.post('/templates', data, { timeout: 0, onUploadProgress }),
  remove: id => api.delete(`/templates/${id}`),
};

export const sponsorsApi = {
  getAll: () => api.get('/sponsors'),
  getAdminAll: () => api.get('/sponsors/admin'),
  create: data => api.post('/sponsors/admin', data, { timeout: 60000 }),
  update: (id, data) => api.put(`/sponsors/admin/${id}`, data, { timeout: 60000 }),
  removePhoto: (id, photoId) => api.delete(`/sponsors/admin/${id}/fotos/${photoId}`),
  remove: id => api.delete(`/sponsors/admin/${id}`),
};

export const projectsApi = {
  getAll: () => api.get('/projects'),
  getAdminAll: () => api.get('/projects/admin'),
  create: data => api.post('/projects/admin', data, { timeout: 120000 }),
  update: (id, data) => api.put(`/projects/admin/${id}`, data, { timeout: 120000 }),
  createUpdate: (id, data) => api.post(`/projects/admin/${id}/actualizaciones`, data, { timeout: 120000 }),
  editUpdate: (id, updateId, data) => api.put(`/projects/admin/${id}/actualizaciones/${updateId}`, data, { timeout: 120000 }),
  removeUpdate: (id, updateId) => api.delete(`/projects/admin/${id}/actualizaciones/${updateId}`),
  removePhoto: (id, photoId) => api.delete(`/projects/admin/${id}/fotos/${photoId}`),
  remove: id => api.delete(`/projects/admin/${id}`),
};

export const pollsApi = {
  getAll: () => api.get('/polls'),
  vote: (id, idopciones) => api.post(`/polls/${id}/vote`, { idopciones }),
  getAdminAll: () => api.get('/polls/admin/all'),
  create: data => api.post('/polls/admin', data, { timeout: 60000 }),
  update: (id, data) => api.put(`/polls/admin/${id}`, data, { timeout: 60000 }),
  updateVisibility: (id, visible) => api.patch(`/polls/admin/${id}/visibility`, { visible }),
  resetVotes: id => api.delete(`/polls/admin/${id}/votes`),
  remove: id => api.delete(`/polls/admin/${id}`),
};

export const complaintsApi = {
  getContext: () => api.get('/complaints/context'),
  create: data => api.post('/complaints', data),
  getAdminAll: params => api.get('/complaints/admin', { params }),
  getAdminConfig: idcampeonato => api.get(`/complaints/admin/config/${idcampeonato}`),
  updateAdminConfig: (idcampeonato, tandas) => api.put(`/complaints/admin/config/${idcampeonato}`, { tandas }),
  markSeen: (id, visto) => api.patch(`/complaints/admin/${id}/seen`, { visto }),
  update: (id, data) => api.put(`/complaints/admin/${id}`, data),
  remove: id => api.delete(`/complaints/admin/${id}`),
};

export const statisticsApi = {
  getOverview: () => api.get('/statistics'),
  searchDrivers: search => api.get('/statistics/drivers', { params: { search } }),
  getDriver: id => api.get(`/statistics/drivers/${id}`),
};

export const workshopApi = {
  get: () => api.get('/workshop'),
  getAdmin: () => api.get('/workshop/admin'),
  getModels: () => api.get('/workshop/admin/models'),
  saveChampionship: (id, data) => api.put(`/workshop/admin/championships/${id}`, data),
  setSound: (id, data) => api.put(`/workshop/admin/championships/${id}/sound`, data, { timeout: 0 }),
  removeSound: id => api.delete(`/workshop/admin/championships/${id}/sound`),
  initModel: (id, data) => api.post(`/workshop/admin/cars/${id}/model/init`, data),
  uploadModelChunk: (id, uploadId, data, onUploadProgress) => api.post(`/workshop/admin/cars/${id}/model/${uploadId}/chunk`, data, { timeout: 0, onUploadProgress }),
  completeModel: (id, uploadId, reemplazar) => api.post(`/workshop/admin/cars/${id}/model/${uploadId}/complete`, { reemplazar }),
  removeModel: id => api.delete(`/workshop/admin/cars/${id}/model`),
  setFrontOpening: (id, abre) => api.put(`/workshop/admin/cars/${id}/front`, { abre }),
  setRims: (id, llantas) => api.put(`/workshop/admin/cars/${id}/rims`, { llantas }, { timeout: 60000 }),
  setTexture: (id, type, data) => api.put(`/workshop/admin/cars/${id}/textures/${type}`, data, { timeout: 0 }),
  removeTexture: (id, type) => api.delete(`/workshop/admin/cars/${id}/textures/${type}`),
};

export const siteApi = {
  getSettings: () => api.get('/site/settings'),
  updateSettings: data => api.put('/site/settings', data),
  getWrapped: () => api.get('/site/wrapped'),
  getWrappedAdmin: () => api.get('/site/wrapped/admin'),
  addWrappedImages: (anio, data, onUploadProgress) => api.post(`/site/wrapped/${anio}/images`, data, { timeout: 0, onUploadProgress }),
  removeWrappedImage: id => api.delete(`/site/wrapped/images/${id}`),
  moveWrappedImage: (id, direccion) => api.put(`/site/wrapped/images/${id}/move`, { direccion }),
  setWrappedSong: (anio, data, onUploadProgress) => api.post(`/site/wrapped/${anio}/song`, data, { timeout: 0, onUploadProgress }),
  removeWrappedSong: anio => api.delete(`/site/wrapped/${anio}/song`),
  setWrappedRelease: (anio, estreno) => api.put(`/site/wrapped/${anio}/estreno`, { estreno }),
};

export const tiktokApi = {
  getReels: () => api.get('/tiktok/reels', { timeout: 20000 }),
  coverUrl: id => `${api.defaults.baseURL}/tiktok/reels/${id}/portada`,
};

export const liveTimingApi = {
  get: championshipId => api.get('/live-timing', { params: { championshipId }, timeout: 12000 }),
  getServers: () => api.get('/live-timing/servidores', { timeout: 12000 }),
  getCars: championshipId => api.get('/live-timing/autos', { params: { championshipId }, timeout: 8000 }),
  mapUrl: (championshipId, key) => `${api.defaults.baseURL}/live-timing/mapa?championshipId=${championshipId}&pista=${encodeURIComponent(key)}`,
};

export const telemetryApi = {
  getLaps: (championshipId, { round, summary } = {}) => api.get('/telemetry/laps', { params: { championshipId, round: round || undefined, summary: summary ? 1 : undefined }, timeout: 15000 }),
  getLap: id => api.get(`/telemetry/laps/${id}`, { timeout: 20000 }),
};

export const clubApi = {
  get: () => api.get('/club'),
  getLiveTiming: id => api.get(id ? `/club/live-timing/${id}` : '/club/live-timing', { timeout: 16000 }),
  getAdmin: () => api.get('/club/admin'),
  discover: () => api.get('/club/admin/discover', { timeout: 30000 }),
  create: data => api.post('/club/admin', data),
  update: (id, data) => api.put(`/club/admin/${id}`, data),
  remove: id => api.delete(`/club/admin/${id}`),
};

export const monitorApi = {
  getStatus: () => api.get('/monitor'),
  update: enabled => api.put('/monitor', { enabled }),
  sendTestEmail: () => api.post('/monitor/test-email'),
};

export const registrationFormsApi = {
  getAll: () => api.get('/registration-forms'),
  getById: id => api.get(`/registration-forms/${id}`),
  start: id => api.post(`/registration-forms/${id}/start`),
  searchDrivers: (id, search, formToken) => api.get(`/registration-forms/${id}/drivers`, { params: { search, formToken } }),
  getPreviousRanking: (id, formToken) => api.get(`/registration-forms/${id}/previous-ranking`, { params: { formToken } }),
  checkNumber: (id, number, driverId, excludeCurrent = false) => api.get(`/registration-forms/${id}/numbers/${number}`, {
    params: {
      ...(driverId ? { idpiloto: driverId } : {}),
      ...(excludeCurrent ? { excludeCurrent: 1 } : {}),
    },
  }),
  checkAvailability: (id, data) => api.post(`/registration-forms/${id}/availability`, data),
  submit: (id, data) => api.post(`/registration-forms/${id}/submit`, data),
  getAdminAll: () => api.get('/registration-forms/admin/all'),
  getImages: id => api.get(`/registration-forms/admin/${id}/images`),
  getFreeDrivers: id => api.get(`/registration-forms/admin/${id}/free-drivers`),
  updateFreeDrivers: (id, idpilotos) => api.put(`/registration-forms/admin/${id}/free-drivers`, { idpilotos }),
  uploadImages: (id, data) => api.post(`/registration-forms/admin/${id}/images`, data, { timeout: 60000 }),
  removeImage: (id, filename) => api.delete(`/registration-forms/admin/${id}/images/${encodeURIComponent(filename)}`),
  initVideoUpload: (id, data) => api.post(`/registration-forms/admin/${id}/videos/init`, data, { timeout: 30000 }),
  uploadVideoChunk: (id, uploadId, data, onUploadProgress) => api.post(`/registration-forms/admin/${id}/videos/${uploadId}/chunk`, data, { timeout: 0, onUploadProgress }),
  completeVideoUpload: (id, uploadId) => api.post(`/registration-forms/admin/${id}/videos/${uploadId}/complete`, {}, { timeout: 120000 }),
  updateVideoSound: (id, filename, sonido) => api.patch(`/registration-forms/admin/${id}/videos/${encodeURIComponent(filename)}`, { sonido }),
  getOfficialCars: id => api.get(`/registration-forms/admin/${id}/official-cars`),
  createOfficialCar: (id, data) => api.post(`/registration-forms/admin/${id}/official-cars`, data, { timeout: 60000 }),
  updateOfficialCar: (id, officialCarId, data) => api.put(`/registration-forms/admin/${id}/official-cars/${officialCarId}`, data, { timeout: 60000 }),
  removeOfficialCar: (id, officialCarId) => api.delete(`/registration-forms/admin/${id}/official-cars/${officialCarId}`),
  getOptions: id => api.get(`/registration-forms/admin/${id}/options`),
  getOptionSelections: id => api.get(`/registration-forms/admin/${id}/options/selections`),
  createOptionGroup: (id, data) => api.post(`/registration-forms/admin/${id}/options/groups`, data),
  updateOptionGroup: (id, groupId, data) => api.put(`/registration-forms/admin/${id}/options/groups/${groupId}`, data),
  moveOptionGroup: (id, groupId, direccion) => api.patch(`/registration-forms/admin/${id}/options/groups/${groupId}/move`, { direccion }),
  removeOptionGroup: (id, groupId) => api.delete(`/registration-forms/admin/${id}/options/groups/${groupId}`),
  createOptionItem: (id, groupId, data) => api.post(`/registration-forms/admin/${id}/options/groups/${groupId}/items`, data, { timeout: 60000 }),
  updateOptionItem: (id, groupId, itemId, data) => api.put(`/registration-forms/admin/${id}/options/groups/${groupId}/items/${itemId}`, data, { timeout: 60000 }),
  removeOptionItem: (id, groupId, itemId) => api.delete(`/registration-forms/admin/${id}/options/groups/${groupId}/items/${itemId}`),
  updateVisibility: (id, visible) => api.patch(`/registration-forms/admin/${id}/visibility`, { visible }),
  saveConfig: (id, data) => api.put(`/registration-forms/admin/${id}`, data),
  removeConfig: id => api.delete(`/registration-forms/admin/${id}`),
};

export default api;
