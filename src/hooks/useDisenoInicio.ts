import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { DISENO_POR_DEFECTO, copiar, empaquetarDiseno, leerDiseno, normalizar, type Widget } from '../lib/widgets';

const clave = (usuario: string) => `gymaccess.inicio.${usuario}`;

function leerLocal(usuario: string): Widget[] | null {
  try {
    const t = localStorage.getItem(clave(usuario));
    return t ? leerDiseno(JSON.parse(t)) : null;
  } catch {
    return null;
  }
}
function escribirLocal(usuario: string, d: Widget[]) {
  try {
    localStorage.setItem(clave(usuario), JSON.stringify(empaquetarDiseno(d)));
  } catch {
    /* sin almacenamiento: queda solo en la base */
  }
}

export type DondeSeGuardo = 'base' | 'navegador';

/**
 * El Inicio que armó el administrador. Se guarda en la base (por cuenta: viaja entre PC y celular).
 * Si la base todavía no tiene la tabla (falta correr schema.sql), queda guardado en este navegador y se avisa.
 * Mientras carga se usa la copia de este navegador (si hay) o el diseño por defecto: así no parpadea.
 */
export function useDisenoInicio() {
  const [diseno, setDiseno] = useState<Widget[]>(() => copiar(DISENO_POR_DEFECTO));
  const [cargando, setCargando] = useState(true);
  const usuario = useRef<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const id = s.session?.user.id ?? null;
      usuario.current = id;
      if (!id) return vivo && setCargando(false);
      const local = leerLocal(id);
      if (local && vivo) setDiseno(local);
      const { data, error } = await supabase.from('inicio_personalizado').select('layout').eq('usuario_id', id).maybeSingle();
      if (!vivo) return;
      if (!error && data) {
        // Un diseño guardado antes de la versión actual se ignora: queda el diseño por defecto (o el de este navegador).
        const d = leerDiseno((data as { layout: unknown }).layout);
        if (d) {
          setDiseno(d);
          escribirLocal(id, d);
        }
      }
      setCargando(false);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  /** Guarda el diseño. Devuelve dónde quedó guardado. */
  const guardar = useCallback(async (nuevo: Widget[]): Promise<DondeSeGuardo> => {
    const d = copiar(normalizar(nuevo) ?? []);
    const id = usuario.current;
    setDiseno(d);
    if (!id) return 'navegador';
    escribirLocal(id, d);
    const { error } = await supabase
      .from('inicio_personalizado')
      .upsert({ usuario_id: id, layout: empaquetarDiseno(d), actualizado: new Date().toISOString() });
    return error ? 'navegador' : 'base';
  }, []);

  return { diseno, cargando, guardar };
}
