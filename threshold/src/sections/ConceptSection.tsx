import { Reveal } from '../components/Reveal';

const KEYWORDS = [
  {
    en: 'Adaptability',
    ko: '적응성',
    body: '물리적 대상의 감지와 상용 로봇 핸드의 가상 파지 동작을 연결합니다.',
    chain: [
      ['Hardware', '조명의 원형 적재판과 압력 센서'],
      ['Robot', 'Allegro Hand V5 Sense, 엄지 1개와 손가락 3개, 구형 파지 자세'],
      ['Software', 'Grasp'],
    ],
  },
  {
    en: 'Sensitivity',
    ko: '민감성',
    body: '입력되는 힘의 차이를 접촉과 변형, 손상 상태의 시각적 변화로 전달합니다.',
    chain: [
      ['Hardware', '연속적인 상대 입력을 감지하는 압력 센서'],
      ['Robot', '손끝 압력 센서 위치에 대응하는 가상의 접촉 영역'],
      ['Software', 'Compression'],
    ],
  },
  {
    en: 'Traceability',
    ko: '추적 가능성',
    body: '물리적인 센서 입력과 가상의 로봇 반응을 기록하여 실험 과정을 확인할 수 있도록 합니다.',
    chain: [
      ['Hardware', '센서값 및 실험 중 입력 기록'],
      ['Robot', '가상 관절 움직임과 실험 단계'],
      ['Software', 'Analysis'],
    ],
  },
];


export function ConceptSection() {
  return (
    <section id="concept" className="section concept" aria-label="Concept and keywords">
      <div className="container">
        <div className="concept__intro grid">
          <p className="concept__main ko t-h3">THRESHOLD는 안정적인 파지와 물체의 손상 사이에 있는 힘의 임계점을 뜻합니다. 세 가지 키워드가 조명, 로봇, 소프트웨어의 설계를 하나로 묶습니다.</p>
        </div>
        <div className="kwrow">
          {KEYWORDS.map((k, i) => (
            <Reveal as="article" key={k.en} className="kw2" delay={i * 80}>
              <h3 className="kw2__en">{k.en}</h3>
              <p className="kw2__ko ko">{k.ko}</p>
              <p className="kw2__body ko c-secondary">{k.body}</p>
              <dl className="kw2__chain">
                {k.chain.map(([layer, text]) => (
                  <div key={layer}>
                    <dt>{layer}</dt>
                    <dd className="ko">{text}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
