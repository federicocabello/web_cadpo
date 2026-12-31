// Botones del taller 3D.
const BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 border px-4 py-2 font-racing text-base font-bold transition-[transform,background-color,color] duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-200';
export const PRIMARY = `${BUTTON} border-blue-300 bg-blue-300 text-black hover:bg-white`;
export const SECONDARY = `${BUTTON} border-white/25 bg-black/40 text-white hover:bg-white hover:text-black`;
export const LOCKED = `${BUTTON} border-white/10 bg-black/20 text-gray-500 hover:border-white/30 hover:text-gray-200`;
export const LOCKED_ON = `${BUTTON} border-white/50 bg-white/10 text-gray-200`;

// Botones de Administración → Taller.
export const ADMIN_BUTTON = 'inline-flex min-h-9 cursor-pointer items-center justify-center gap-2 border px-3 py-1.5 text-[13px] font-bold transition-[transform,background-color,color] duration-150 active:scale-[0.98] disabled:cursor-default disabled:opacity-40';
export const ADMIN_PLAIN = `${ADMIN_BUTTON} border-white/20 bg-black/30 text-gray-200 hover:border-blue-300 hover:text-white`;
export const ADMIN_STRONG = `${ADMIN_BUTTON} border-blue-300 bg-blue-300 text-black hover:bg-white`;
