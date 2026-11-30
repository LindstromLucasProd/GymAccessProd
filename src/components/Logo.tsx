import type { CSSProperties } from 'react';
import { useMarca } from '../lib/marca';
import { TEMA_AMARILLO, temaDe } from '../lib/temas';

/**
 * Logo de la app, con los colores del tema elegido en Configuración → Marca.
 *  · `mark`: solo el símbolo (la "G"): pantalla de arranque, menú del panel y login del personal.
 *  · `wordmark`: el logo completo, con una versión para fondo claro y otra para fondo oscuro. Si el gimnasio tiene su propio
 *    nombre, se muestra el nombre como texto.
 *  · `descriptor`: el logo con la frase "Gestión y acceso para gimnasios" (solo existe en amarillo; los otros temas van sin ella).
 */
export function Logo({
  kind = 'wordmark',
  height = 32,
  descriptor = false,
  className = '',
}: {
  kind?: 'mark' | 'wordmark';
  height?: number;
  descriptor?: boolean;
  className?: string;
}) {
  const marca = useMarca();
  const tema = temaDe(marca.acento);
  const style = { '--logo-h': `${height}px` } as CSSProperties;
  if (kind === 'mark')
    return <img src={tema.simbolo} alt="GymAccess" className={`logo logo-mark ${className}`.trim()} style={style} draggable={false} />;

  if (marca.nombre !== 'GymAccess') {
    return (
      <span className={`logo logo-texto ${className}`.trim()} style={style}>
        {marca.nombre}
      </span>
    );
  }
  const conFrase = descriptor && tema === TEMA_AMARILLO;
  const claro = conFrase ? '/logo-descriptor-claro.png' : tema.logoClaro;
  const oscuro = conFrase ? '/logo-descriptor-oscuro.png' : tema.logoOscuro;
  return (
    <>
      <img src={claro} alt="GymAccess" className={`logo logo-on-light ${className}`.trim()} style={style} draggable={false} />
      <img src={oscuro} alt="GymAccess" className={`logo logo-on-dark ${className}`.trim()} style={style} draggable={false} />
    </>
  );
}
