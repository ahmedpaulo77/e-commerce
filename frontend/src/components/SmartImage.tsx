import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '../lib/format';

interface SmartImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
}

export function SmartImage({ src, alt, className, imgClassName, loading = 'lazy' }: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span className={cn('smart-image-fallback', className)} role="img" aria-label={alt}>
        <ImageOff size={26} />
        <span>{alt.slice(0, 28)}</span>
      </span>
    );
  }

  return (
    <span className={cn('smart-image', className)}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        className={imgClassName}
        onError={() => setFailed(true)}
        draggable={false}
      />
    </span>
  );
}
