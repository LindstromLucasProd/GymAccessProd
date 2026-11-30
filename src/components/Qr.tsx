import { useEffect, useState } from 'react';

/** SVG del código QR de una dirección ('' mientras se arma o si no hay dirección). La librería se carga recién acá, no con el resto de la app. */
export function useQrSvg(url: string): string {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (!url) {
      setSvg('');
      return;
    }
    let vivo = true;
    import('qrcode')
      .then((m) => m.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0b0b0b', light: '#ffffff' } }))
      .then((s) => vivo && setSvg(s))
      .catch(() => vivo && setSvg(''));
    return () => {
      vivo = false;
    };
  }, [url]);
  return svg;
}

/** Dibuja el código QR (SVG) de una dirección. `descripcion` es lo que lee el lector de pantalla (por defecto, la dirección). */
export function Qr({ url, className = 'inst-qr', descripcion }: { url: string; className?: string; descripcion?: string }) {
  const svg = useQrSvg(url);
  return (
    <div className={className} role="img" aria-label={descripcion ?? `Código QR de ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />
  );
}
