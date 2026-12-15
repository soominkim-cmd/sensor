/** Ordered operation steps on one thin line. `index` = current step (steps.length = all complete). */
export function OperationProgress({ index, steps }: { index: number; steps: string[] }) {
  return (
    <ol className="opprog" aria-label="Operation progress" style={{ ['--steps' as string]: steps.length }}>
      {steps.map((s, i) => {
        const state = index > i ? 'done' : index === i ? 'current' : 'todo';
        return (
          <li key={s} className={`opprog__step is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="opprog__mark" aria-hidden="true" />
            <span className="opprog__label">{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
