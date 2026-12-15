import { useState, type ReactNode } from 'react';
import { assets, assetUrl, type AssetKey } from '../config/assets';

interface TechnicalFigureProps {
  asset?: AssetKey;
  /** SVG concept diagram shown when the asset is missing. */
  fallback?: ReactNode;
  caption?: ReactNode;
  /** Overrides the reserved ratio. */
  ratio?: string;
  className?: string;
  /** Overlay children (e.g. annotations) placed over a real image only. */
  overlay?: ReactNode;
  conceptLabel?: string;
}

/**
 * One figure, three honest states:
 * 1. Real image from the asset manifest.
 * 2. SVG concept diagram, labelled as such.
 * 3. Reserved empty frame describing the image still to be added.
 * Broken images fall back automatically — no broken-image icon is ever shown.
 */
export function TechnicalFigure({ asset, fallback, caption, ratio, className = '', overlay, conceptLabel = 'Concept diagram' }: TechnicalFigureProps) {
  const entry = asset ? assets[asset] : undefined;
  const [failed, setFailed] = useState(false);
  const hasImage = !!entry?.src && !failed;

  return (
    <figure className={`tfig ${className}`}>
      {hasImage ? (
        <div className="tfig__media" style={{ aspectRatio: ratio ?? entry!.ratio }}>
          <img src={assetUrl(entry!.src!)} alt={entry!.alt} loading="lazy" onError={() => setFailed(true)} />
          {overlay}
        </div>
      ) : fallback ? (
        <div className="tfig__svg" style={ratio ? { aspectRatio: ratio } : undefined}>
          {fallback}
        </div>
      ) : (
        <div className="tfig__empty" style={{ aspectRatio: ratio ?? entry?.ratio ?? '4 / 3' }}>
          <span className="tfig__empty-brief">{entry?.brief}</span>
          <span className="tfig__empty-note">이미지 추가 예정</span>
        </div>
      )}
      {(caption || (!hasImage && fallback)) && (
        <figcaption className="t-caption">
          {!hasImage && fallback && <span className="tfig__tag">{conceptLabel}</span>}
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
