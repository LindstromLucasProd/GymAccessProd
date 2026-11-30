import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { IconDownload } from '../../components/Icons';
import { useQrSvg } from '../../components/Qr';
import { DIAS_CODIGO, fmtCodigo } from '../../lib/credenciales';
import { fmtDni } from '../../lib/format';
import './hojaPines.css';

export type CodigoParaImprimir = { dni: string; nombre: string; codigo: string };
export type FormatoHoja = 'lista' | 'tarjetas';

const COMO_ACTIVAR = `Entrá a la app, tocá «Registrarse», escribí tu DNI y poné el código: ahí creás tu PIN. Sirve una sola vez y vence en ${DIAS_CODIGO} días.`;

/**
 * Hoja para imprimir códigos de activación: una lista A4 o tarjetas de 85,6 × 54 mm (2 × 5 por hoja). Vive en un portal fuera de
 * `#root`, oculto en pantalla; al imprimir se oculta todo lo demás. El QR es uno solo para todos: lleva a la app y nunca el DNI
 * ni el código. Los códigos solo están en el DOM mientras haya algo para imprimir.
 */
export function useImpresionCodigos(items: readonly CodigoParaImprimir[], gimnasio: string, url: string) {
  const [formato, setFormato] = useState<FormatoHoja>('tarjetas');
  const qr = useQrSvg(items.length === 0 ? '' : url);

  const imprimir = (f: FormatoHoja) => {
    flushSync(() => setFormato(f));
    const clase = 'cred-imprimiendo';
    document.body.classList.add(clase);
    const fin = () => {
      document.body.classList.remove(clase);
      window.removeEventListener('afterprint', fin);
    };
    window.addEventListener('afterprint', fin);
    window.print();
  };

  const hoja =
    items.length === 0
      ? null
      : createPortal(
          <div className={`cred-print cred-print--${formato}`} aria-hidden="true">
            {formato === 'lista' ? (
              <>
                <header className="cred-print__cab">
                  <div>
                    <h1>{gimnasio}</h1>
                    <p>{COMO_ACTIVAR}</p>
                  </div>
                  <div className="cred-print__qr" dangerouslySetInnerHTML={{ __html: qr }} />
                </header>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Alumno</th>
                      <th scope="col">DNI</th>
                      <th scope="col">Código</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.dni}>
                        <td>{i.nombre}</td>
                        <td>{fmtDni(i.dni)}</td>
                        <td className="cred-print__pin">{fmtCodigo(i.codigo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <div className="cred-print__tarjetas">
                {items.map((i) => (
                  <article key={i.dni} className="cred-print__tarjeta">
                    <div className="cred-print__datos">
                      <h2>{gimnasio}</h2>
                      <p className="cred-print__quien">{i.nombre}</p>
                      <p>DNI {fmtDni(i.dni)}</p>
                      <p className="cred-print__pin">{fmtCodigo(i.codigo)}</p>
                      <p className="cred-print__nota">{COMO_ACTIVAR}</p>
                    </div>
                    <div className="cred-print__qr" dangerouslySetInnerHTML={{ __html: qr }} />
                  </article>
                ))}
              </div>
            )}
          </div>,
          document.body,
        );

  return { hoja, imprimir };
}

/** Botones de impresión con el aviso de que un PDF deja los códigos en un archivo. */
export function BotonesImprimir({
  onImprimir,
  formatos = ['lista', 'tarjetas'],
}: {
  onImprimir: (f: FormatoHoja) => void;
  formatos?: FormatoHoja[];
}) {
  return (
    <div className="cred-imprimir">
      <div className="cred-imprimir__botones">
        {formatos.includes('lista') && (
          <button type="button" className="btn btn-s" onClick={() => onImprimir('lista')}>
            <IconDownload size={18} sw={2} /> Imprimir lista A4
          </button>
        )}
        {formatos.includes('tarjetas') && (
          <button type="button" className="btn btn-s" onClick={() => onImprimir('tarjetas')}>
            <IconDownload size={18} sw={2} /> Imprimir tarjetas
          </button>
        )}
      </div>
      <p className="cred-imprimir__aviso">
        Si en vez de imprimir lo guardás como PDF, los códigos quedan en un archivo de esta computadora: borralo después.
      </p>
    </div>
  );
}
