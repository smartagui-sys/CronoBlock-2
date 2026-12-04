import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { getCachedPhotoUrl, loadPhotoDataUrl, subscribePhotoCache } from '../utils/photoStorage';

interface StoredPhotoImageProps {
  photoId: string;
  alt: string;
  className?: string;
}

export const StoredPhotoImage: React.FC<StoredPhotoImageProps> = ({
  photoId,
  alt,
  className = '',
}) => {
  const [src, setSrc] = useState<string | null>(() => getCachedPhotoUrl(photoId) ?? null);

  useEffect(() => {
    let active = true;
    const cached = getCachedPhotoUrl(photoId);
    if (cached) {
      setSrc(cached);
    } else {
      void loadPhotoDataUrl(photoId).then((loaded) => {
        if (active && loaded) {
          setSrc(loaded);
        }
      });
    }

    const unsub = subscribePhotoCache(() => {
      const latest = getCachedPhotoUrl(photoId);
      if (active && latest) {
        setSrc(latest);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [photoId]);

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-light-surface-container dark:bg-dark-surface-container text-light-outline dark:text-dark-outline ${className}`}
      >
        <ImageIcon className="w-4 h-4 opacity-60" />
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} loading="lazy" />;
};
