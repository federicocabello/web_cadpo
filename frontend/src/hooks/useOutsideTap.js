import { useEffect, useRef } from 'react';

// Avisa cuando se hace clic o se toca fuera del elemento. Usa `pointerup` para que desplazar la página en el celular no cuente.
export default function useOutsideTap(elementRef, onOutside) {
  const callback = useRef(onOutside);
  useEffect(() => { callback.current = onOutside; }, [onOutside]);
  useEffect(() => {
    const handle = event => { if (!elementRef.current?.contains(event.target)) callback.current(); };
    document.addEventListener('pointerup', handle);
    return () => document.removeEventListener('pointerup', handle);
  }, [elementRef]);
}
