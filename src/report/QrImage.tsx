import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * 用 qrcode 生成二维码 dataURL。
 * 失败或为空时渲染同尺寸占位，不阻塞页面。
 */
export function QrImage({
  text,
  size = 140,
  className,
  alt = '二维码',
}: {
  text: string;
  size?: number;
  className?: string;
  alt?: string;
}) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let alive = true;
    if (!text) {
      setSrc('');
      return;
    }
    QRCode.toDataURL(text, {
      width: Math.max(240, size * 2),
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#181a1eff', light: '#fffcf7ff' },
    })
      .then((url) => {
        if (alive) setSrc(url);
      })
      .catch(() => {
        if (alive) setSrc('');
      });
    return () => {
      alive = false;
    };
  }, [text, size]);

  if (!src) {
    return (
      <span
        className={className ? `rp-qr-placeholder ${className}` : 'rp-qr-placeholder'}
        style={{ width: size, height: size }}
        aria-hidden
      />
    );
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      className={className ? `rp-qr-img ${className}` : 'rp-qr-img'}
      style={{ width: size, height: size }}
    />
  );
}
