import { Link } from 'react-router-dom';
import { ShareIcon } from '../components/InstallApp';
import { Qr } from '../components/Qr';
import { IconChevronLeft, IconDownload } from '../components/Icons';
import { isIOS, isStandalone, useInstall } from '../lib/pwa';
import './instalar.css';

const Paso = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <li>
    <span className="num">{n}</span>
    <span>{children}</span>
  </li>
);

/** Página opcional: cómo instalar la app en el celular, y un QR para compartir/imprimir. Nada de esto es obligatorio. */
export default function Instalar() {
  const { mode, install } = useInstall();
  const url = `${window.location.origin}/instalar`;
  const instalada = isStandalone();
  const ios = isIOS();

  return (
    <main className="inst">
      <Link to="/" className="inst-back">
        <IconChevronLeft size={20} sw={2.6} /> Volver
      </Link>

      <header className="inst-head">
        <img src="/icon-192.png" alt="" width={64} height={64} />
        <h1>Instalá GymAccess</h1>
        <p>Es opcional. Queda como una app más en tu pantalla de inicio y se abre en un toque.</p>
      </header>

      <section className="inst-card">
        {instalada ? (
          <p className="inst-ok">✓ Ya la tenés instalada en este celular.</p>
        ) : mode === 'prompt' ? (
          <button className="btn btn-y inst-btn" onClick={install}>
            <IconDownload size={20} sw={2.4} /> Instalar la app
          </button>
        ) : ios ? (
          <ol className="inst-steps">
            <Paso n={1}>
              Abrí esta página en <b>Safari</b>.
            </Paso>
            <Paso n={2}>
              Tocá <ShareIcon /> <b>Compartir</b>.
            </Paso>
            <Paso n={3}>
              Elegí <b>Agregar a inicio</b> y confirmá.
            </Paso>
          </ol>
        ) : (
          <ol className="inst-steps">
            <Paso n={1}>
              Abrí esta página en <b>Chrome</b>.
            </Paso>
            <Paso n={2}>
              Tocá el menú <b>⋮</b> (arriba a la derecha).
            </Paso>
            <Paso n={3}>
              Elegí <b>Instalar app</b> o <b>Agregar a pantalla de inicio</b>.
            </Paso>
          </ol>
        )}
      </section>

      <section className="inst-card inst-print">
        <h2>Escanealo con el celular</h2>
        <Qr url={url} />
        <p className="inst-url">{url}</p>
        <button className="btn btn-s inst-noprint" onClick={() => window.print()}>
          Imprimir este código
        </button>
      </section>
    </main>
  );
}
