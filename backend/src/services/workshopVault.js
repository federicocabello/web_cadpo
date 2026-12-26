// Entrega de los archivos del taller 3D. No están en ninguna carpeta pública: cada visita acuerda una clave propia
// con el servidor (ECDH) y recibe los archivos cifrados con ella (AES-256-GCM). Lo que se ve en la red no sirve suelto.
const crypto = require('crypto');

const SESSION_MS = 15 * 60 * 1000;
const secret = () => {
  const value = process.env.ADMIN_SESSION_SECRET || process.env.DB_PASSWORD;
  if (!value) throw new Error('Falta configurar ADMIN_SESSION_SECRET');
  return crypto.createHmac('sha256', value).update('cadpo-taller-3d').digest();
};
const hashIp = ip => crypto.createHmac('sha256', secret()).update(String(ip)).digest('base64url');

const encrypt = (data, key) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
};
const decrypt = (data, key) => {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
};

// La clave viaja en el pase, cifrada con el secreto del servidor: así no hay que guardar nada entre pedidos.
const openSession = (clientKey, { ip, admin = false }) => {
  const exchange = crypto.createECDH('prime256v1');
  const publicKey = exchange.generateKeys();
  let shared;
  try { shared = exchange.computeSecret(Buffer.from(String(clientKey), 'base64')); } catch { throw Object.assign(new Error('Clave no válida'), { statusCode: 400 }); }
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.alloc(0), 'cadpo-taller', 32));
  const pass = encrypt(Buffer.from(JSON.stringify({ key: key.toString('base64'), ip: hashIp(ip), admin, until: Date.now() + SESSION_MS })), secret());
  return { clave: publicKey.toString('base64'), pase: pass.toString('base64'), vence: SESSION_MS };
};
const readSession = (pass, ip) => {
  try {
    const session = JSON.parse(decrypt(Buffer.from(String(pass), 'base64'), secret()).toString());
    if (session.until < Date.now() || session.ip !== hashIp(ip)) return null;
    return { key: Buffer.from(session.key, 'base64'), admin: session.admin };
  } catch { return null; }
};

// Tope de pedidos por conexión, para que nadie junte todo de corrido.
const WINDOW_MS = 10 * 60 * 1000;
const createLimit = max => {
  const seen = new Map();
  return ip => {
    const now = Date.now();
    if (seen.size > 5000) seen.forEach((entry, key) => { if (entry.until < now) seen.delete(key); });
    let entry = seen.get(ip);
    if (!entry || entry.until < now) { entry = { count: 0, until: now + WINDOW_MS }; seen.set(ip, entry); }
    entry.count += 1;
    return entry.count <= max;
  };
};

module.exports = { createLimit, encrypt, openSession, readSession };
