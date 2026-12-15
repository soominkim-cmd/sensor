import { useEffect, useState } from 'react';
import QR from 'qrcode';

/** Renders a scannable QR only for a real URL. Returns null otherwise. */
export function QRCode({ url, size = 120, label, dark = '#14171C', light = '#E5E5E5' }: { url: string | null; size?: number; label?: string; dark?: string; light?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    QR.toString(url, {
      type: 'svg',
      margin: 1,
      color: { dark, light },
      errorCorrectionLevel: 'M',
    }).then(setSvg);
  }, [url, dark, light]);
  if (!url || !svg) return null;
  return (
    <figure className="qr" style={{ width: size }}>
      <div className="qr__code" dangerouslySetInnerHTML={{ __html: svg }} />
      {label && <figcaption className="t-caption">{label}</figcaption>}
    </figure>
  );
}
