import { MaskTitle } from '../components/FullBleed';
import { LampTurntable } from '../components/LampTurntable';
import { PressReveal, Chooser, Swatches, Sequence, hasImage } from '../components/Explore';
import { project } from '../config/project';
import type { AssetKey } from '../config/assets';


const DETAIL = [
  { asset: 'offloadDetail' as AssetKey, title: 'Light head to frame', body: '광원 블록을 알루미늄 암에 볼트로 고정하고, 코너 브래킷으로 기둥과 잇습니다.' },
  { asset: 'offloadJoint' as AssetKey, title: 'Frame and base', body: '알루미늄 프로파일을 베이스 블록에 끼우고 볼트 2개로 고정합니다.' },
  { asset: 'offloadPlatform' as AssetKey, title: 'Pressure-sensing plate', body: '적재판 아래의 압력 센서가 하중과 누르는 힘을 상대 입력으로 감지합니다.' },
];

const INTERACTION = [
  { asset: 'interactionPlace' as AssetKey, title: 'Place', body: '토마토를 올리면 Grasp 실험이 시작됩니다.' },
  { asset: 'interactionPress' as AssetKey, title: 'Press', body: '누르는 힘이 Compression의 상대 입력이 됩니다.' },
  { asset: 'interactionMobile' as AssetKey, title: 'Check', body: '휴대폰의 Interface에서 실험 단계와 결과를 확인합니다.' },
];

const CMF = [
  { asset: 'cmfWhite' as AssetKey, title: 'Matte White Housing', body: '광원과 베이스를 무광 백색으로 마감해 원형 형태를 단순하게 드러냅니다.' },
  { asset: 'cmfAluminium' as AssetKey, title: 'Aluminium Profile', body: '구조 프레임은 알루미늄 프로파일을 그대로 노출해 모듈형 체결 구조를 보여줍니다.' },
  { asset: 'cmfDiffuser' as AssetKey, title: 'Light Source and Diffuser', body: '광원 하단의 확산판이 빛을 고르게 퍼뜨려 적재판 위를 비춥니다.' },
];

/** Physical Interface — renders, hardware detail, interaction, CMF and improvements. */
export function HardwareSection() {
  return (
    <section id="hardware" className="hw3" aria-labelledby="hw-title">
      <div className="container hw3__block">
        <div className="hw3__head">
          <MaskTitle id="hw-title" className="t-h1">Main Concept</MaskTitle>
          <p className="ko t-body-lg c-secondary">조명은 실험 대상을 올려놓는 입력 장치로 작동하고, 결과를 빛으로 알려주는 피드백 장치 역할을 합니다.</p>
        </div>
        <PressReveal base="offloadSide" burst="lampTomato" />
        <div className="hw3__duo hw3__duo--solo">
          <figure className="hw3__duo-item">
            <div className="hw3__model">
              <LampTurntable />
            </div>
          </figure>
        </div>
      </div>

      <div className="container hw3__block">
        <MaskTitle as="h3" className="t-h2 hw3__h">Detail</MaskTitle>
        <Chooser items={DETAIL} ratio="842 / 595" label="Details" />
      </div>

      {INTERACTION.some((x) => hasImage(x.asset)) && (
        <div className="container hw3__block">
          <MaskTitle as="h3" className="t-h2 hw3__h">Interaction</MaskTitle>
          <Sequence items={INTERACTION} label="Interaction" />
        </div>
      )}

      {CMF.some((x) => hasImage(x.asset)) && (
        <div className="container hw3__block">
          <MaskTitle as="h3" className="t-h2 hw3__h">CMF</MaskTitle>
          <Swatches items={CMF} label="Materials" />
        </div>
      )}

      <div className="container hw3__block">
        <MaskTitle as="h3" className="t-h2 hw3__h">Hardware Improvements</MaskTitle>
        <div className="hw3__pair imp">
          {project.improvements.map((im) => (
            <article key={im.id} className="imp__item">
              <h4 className="imp__title">
                {im.title}
                <span className="ko">{im.subtitle}</span>
              </h4>
              <p className="ko c-secondary imp__body">{im.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
