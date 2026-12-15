export interface AnnotationItem {
  id: string;
  title: string;
  body: string;
  /** Position over the real image, in % — only used when a real image is present. */
  x?: number;
  y?: number;
  pending?: boolean;
}

/** Numbered callout markers placed over a real photograph. */
export function AnnotationMarkers({ items }: { items: AnnotationItem[] }) {
  return (
    <>
      {items
        .filter((i) => i.x !== undefined && i.y !== undefined)
        .map((i) => (
          <span key={i.id} className="anno-marker" style={{ left: `${i.x}%`, top: `${i.y}%` }}>
            <span className="t-mono">{i.id}</span>
          </span>
        ))}
    </>
  );
}

/** The legend that pairs with markers; also stands alone when no image exists yet. */
export function AnnotationList({ items }: { items: AnnotationItem[] }) {
  return (
    <ol className="anno-list">
      {items.map((i) => (
        <li key={i.id}>
          <span className="anno-list__id t-mono">{i.id}</span>
          <div>
            <h4 className="anno-list__title">{i.title}</h4>
            <p className="anno-list__body c-secondary">{i.body}</p>
            {i.pending && <p className="t-caption">정확한 모델과 설치 위치는 실제 자료 확인 후 표시합니다.</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
