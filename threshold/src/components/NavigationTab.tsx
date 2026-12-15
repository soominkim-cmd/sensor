import { NavLink } from 'react-router-dom';

export interface TabItem {
  to: string;
  label: string;
  end?: boolean;
}

/** Text tabs with a thin underline for the current page. Used in the header and inside Interface. */
export function NavigationTab({ items, ariaLabel, size = 'md' }: { items: TabItem[]; ariaLabel: string; size?: 'md' | 'lg' }) {
  return (
    <nav aria-label={ariaLabel} className={`navtab navtab--${size}`}>
      <ul>
        {items.map((it) => (
          <li key={it.to}>
            <NavLink to={it.to} end={it.end} className={({ isActive }) => `navtab__link${isActive ? ' is-active' : ''}`}>
              {it.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
