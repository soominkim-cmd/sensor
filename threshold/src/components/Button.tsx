import type { ReactNode, MouseEventHandler } from 'react';
import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'text';

interface ButtonProps {
  variant?: Variant;
  to?: string;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement | HTMLAnchorElement>;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  type?: 'button' | 'submit';
  ariaLabel?: string;
  external?: boolean;
}

/** Design-system button. Primary = solid Technical White, Secondary = outline, Text = underlined link. */
export function Button({
  variant = 'primary',
  to,
  href,
  onClick,
  disabled,
  children,
  className = '',
  type = 'button',
  ariaLabel,
  external,
}: ButtonProps) {
  const cls = `btn btn--${variant} ${className}`;
  const inner = (
    <>
      <span>{children}</span>
      {variant !== 'text' && (
        <svg className="btn__arrow" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 7h10M8 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )}
    </>
  );
  if (to && !disabled) {
    return (
      <Link className={cls} to={to} aria-label={ariaLabel}>
        {inner}
      </Link>
    );
  }
  if (href && !disabled) {
    return (
      <a
        className={cls}
        href={href}
        aria-label={ariaLabel}
        onClick={onClick}
        {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      >
        {inner}
      </a>
    );
  }
  return (
    <button className={cls} type={type} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
      {inner}
    </button>
  );
}
