import { FullBleed, MaskTitle } from '../components/FullBleed';
import { Reveal } from '../components/Reveal';
import { references } from '../config/project';


/**
 * Chapter 2 — one continuous story in four scenes:
 * the need for automation → why tomato → current research → design opportunity.
 */
export function BackgroundChapter() {
  const r = references[0];
  return (
    <div className="bgch" id="background">
      {/* A. The need for automation */}
      <FullBleed asset="background" overlay={0.5} label="The need for automation">
        <MaskTitle className="fb__title t-h1">The Need for Automation</MaskTitle>
        <Reveal as="p" className="fb__body ko">
          농업 노동력 부족과 인건비 상승으로 수확 자동화의 필요성이 커지고 있습니다. 특히 개별 과실을 선별해 수확해야 하는 시설재배 환경에서 로봇 기술이 연구되고 있습니다.
        </Reveal>
      </FullBleed>

      {/* B. Why tomato? */}
      <FullBleed asset="bgHandHarvest" overlay={0.3} shade="left" align="left" height="tall" focal="60% 50%" label="Why tomato">
        <div className="fb__col">
          <MaskTitle className="fb__title t-h1">Why Tomato?</MaskTitle>
          <Reveal as="p" className="fb__body ko">
            토마토는 부드러운 표면과 내부 조직을 가진 작물로, 과도한 파지력과 충격에 손상될 수 있습니다. 따라서 안정적인 파지와 섬세한 힘 조절을 함께 요구합니다.
          </Reveal>
        </div>
      </FullBleed>

      {/* C. Current research */}
      <section className="research2" aria-labelledby="research-title">
        <div className="research2__photo">
          <img src={`${import.meta.env.BASE_URL}assets/bg-robot-harvester.webp`} alt="A tomato harvesting robot with vision lights beside tomato trusses" loading="lazy" />
          <div className="research2__overlay" />
        </div>
        <div className="container research2__grid">
          <div className="research2__text">
            <MaskTitle id="research-title" className="t-h2">Current Research</MaskTitle>
            <Reveal as="p" className="ko research2__body">
              최근 로봇 연구는 유연한 그리퍼, 힘 감지 센서, 피드백 제어를 결합해 연약한 작물을 안정적으로 다루는 방법을 찾고 있습니다.
            </Reveal>
          </div>
          <Reveal as="dl" className="research2__nums">
            <div>
              <dt>Grasp force</dt>
              <dd>
                0.20–0.50<span> N</span>
              </dd>
            </div>
            <div>
              <dt>Success rate</dt>
              <dd>
                ≈80<span>%</span>
              </dd>
            </div>
            <div>
              <dt>Average cycle time</dt>
              <dd>
                24.34<span> s</span>
              </dd>
            </div>
          </Reveal>
          <div className="research2__cite">
            <p>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>
              . {r.authors}. {r.venue}, {r.month}.
            </p>
          </div>
        </div>
      </section>

      {/* D. Design opportunity */}
      <FullBleed asset="bgSoftGripper" overlay={0.68} label="Design opportunity" focal="50% 60%">
        <MaskTitle className="fb__title t-display">How much force is enough?</MaskTitle>
        <Reveal as="p" className="fb__body ko">
          물체를 안정적으로 잡으면서도 손상을 최소화하는 접촉 조건은 어떻게 설계할 수 있을까요? 실제 로봇을 만들기에 앞서, 물리적 입력에 따른 가상의 파지 동작과 물체의 반응을 탐색하는 프로토타이핑 인터페이스를 제안합니다.
        </Reveal>
      </FullBleed>

    </div>
  );
}
