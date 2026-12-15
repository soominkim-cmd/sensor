import { project } from '../config/project';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <span>
          {project.name} — {project.software}
        </span>
        <span>
          {project.course}, {project.school}, {project.track}, {project.year}
        </span>
        {project.githubUrl ? (
          <a href={project.githubUrl} target="_blank" rel="noreferrer">
            GitHub
          </a>
        ) : null}
      </div>
    </footer>
  );
}
