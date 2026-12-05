const path = require('path');

// La opción de sonido viaja en el nombre del archivo, así no hace falta una tabla aparte.
const videoExtensions = new Set(['.mp4', '.webm']);
const soundSuffix = '-con-sonido';

const isRegistrationVideo = filename => videoExtensions.has(path.extname(filename).toLowerCase());
const hasSound = filename => path.basename(filename, path.extname(filename)).endsWith(soundSuffix);
const withSoundOption = (filename, sound) => {
  const extension = path.extname(filename);
  const base = path.basename(filename, extension);
  const cleanBase = base.endsWith(soundSuffix) ? base.slice(0, -soundSuffix.length) : base;
  return `${cleanBase}${sound ? soundSuffix : ''}${extension}`;
};

module.exports = { hasSound, isRegistrationVideo, withSoundOption };
