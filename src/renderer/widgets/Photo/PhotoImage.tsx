import type { CSSProperties } from 'react';
import { clampCrop, cropTransformStyle } from '../../../shared/photo/crop';
import { photoMediaUrl, type PhotoCrop } from '../../../shared/photo/types';

interface PhotoImageProps {
  imageId: string;
  crop?: PhotoCrop;
  className?: string;
  style?: CSSProperties;
}

export function PhotoImage({ imageId, crop, className = '', style }: PhotoImageProps) {
  const safe = clampCrop(crop);
  return (
    <div className={`photo-viewport ${className}`} style={style}>
      <img
        className="photo-image"
        src={photoMediaUrl(imageId)}
        alt=""
        draggable={false}
        style={{ transform: cropTransformStyle(safe) }}
      />
    </div>
  );
}
