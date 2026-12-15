import { project } from '../config/project';

/**
 * THRESHOLD wordmark — capitals only, no icon. `suffix` adds the model name in the Interface.
 */
export function Wordmark({ suffix }: { suffix?: string }) {
  return (
    <>
      <span className="wordmark__name">{project.name}</span>
      {suffix && <span className="wordmark__suffix">{suffix}</span>}
    </>
  );
}
