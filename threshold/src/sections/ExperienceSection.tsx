import { Button } from '../components/Button';
import { QRCode } from '../components/QRCode';
import { project, references } from '../config/project';

export function ExperienceSection() {
  return (
    <section id="experience" className="section xp" aria-label="Launch the interface">
      <div className="container">
        <div className="xp__scan">
          <div className="xp__qrbox">
            {project.deployedInterfaceUrl ? (
              <QRCode url={project.deployedInterfaceUrl} size={220} dark="#000000" light="#FFFFFF" />
            ) : (
              <p className="ko xp__qrpending">배포 주소가 연결되면 QR 코드가 표시됩니다.</p>
            )}
          </div>
          <p className="xp__scantext">Scan to experience {project.name}.</p>
          <div className="xp__links">
            <Button href={project.deployedInterfaceUrl ?? './interface/'}>Launch Interface</Button>
            {project.githubUrl ? (
              <a className="xp__gh" href={project.githubUrl} target="_blank" rel="noreferrer">
                GitHub
              </a>
            ) : null}
          </div>
        </div>
        <div className="xp__meta">
          <dl>
            <div>
              <dt>Project</dt>
              <dd>{project.name}</dd>
            </div>
            <div>
              <dt>Course</dt>
              <dd>
                {project.course}, {project.school}
              </dd>
            </div>
            <div>
              <dt>Track</dt>
              <dd>{project.track}</dd>
            </div>
            <div>
              <dt>Year</dt>
              <dd>{project.year}</dd>
            </div>
            {project.authors.length > 0 && (
              <div>
                <dt>Design</dt>
                <dd>{project.authors.join(', ')}</dd>
              </div>
            )}
            <div>
              <dt>GitHub</dt>
              <dd>{project.githubUrl ? <a href={project.githubUrl}>{project.githubUrl.replace('https://', '')}</a> : <span className="c-muted">—</span>}</dd>
            </div>
          </dl>
          <div className="xp__refs">
            <h3 className="xp__refh">References</h3>
            <ol>
              {references.map((r) => (
                <li key={r.id}>
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {r.title || '수확 이후 로봇 그리퍼 취급에 따른 토마토 내부 손상 연구'}
                  </a>
                  <span className="c-muted">
                    {' '}
                    {[r.authors, r.venue, r.month].filter(Boolean).join(', ')}
                    {r.doi ? `. doi:${r.doi}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
