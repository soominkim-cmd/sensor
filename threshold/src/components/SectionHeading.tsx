import type { ReactNode } from 'react';
import { Reveal } from './Reveal';

interface SectionHeadingProps {
  title: ReactNode;
  subtitle?: ReactNode;
  lead?: ReactNode;
  size?: 'h1' | 'h2';
  layout?: 'stack' | 'split';
  className?: string;
}

/**
 * Section title block. `split` puts the title left and lead right on desktop;
 * `stack` keeps them in one column. Sections pick different layouts so the page
 * does not repeat one template.
 */
export function SectionHeading({ title, subtitle, lead, size = 'h2', layout = 'stack', className = '' }: SectionHeadingProps) {
  return (
    <Reveal className={`sh sh--${layout} ${className}`}>
      <div className="sh__title">
        <h2 className={size === 'h1' ? 't-h1 balance' : 't-h2 balance'}>{title}</h2>
        {subtitle && <p className="sh__subtitle t-body-lg c-secondary">{subtitle}</p>}
      </div>
      {lead && <div className="sh__lead t-body-lg c-secondary pretty">{lead}</div>}
    </Reveal>
  );
}
