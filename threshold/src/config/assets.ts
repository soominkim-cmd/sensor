/**
 * Asset manifest — every image on the Overview is referenced from here.
 *
 * To add a real image: put the file in /public/assets/ and set `src`
 * to 'assets/<file>'. While `src` is null, the site renders the reserved
 * frame (or the labelled SVG concept diagram) instead — never a broken image.
 */

export interface AssetEntry {
  src: string | null;
  alt: string;
  /** Aspect ratio reserved in the layout, as "w / h". */
  ratio: string;
  /** What the image must show — also used as the empty-state caption. */
  brief: string;
}

const a = (brief: string, alt: string, ratio = '4 / 3', src: string | null = null): AssetEntry => ({
  src,
  alt,
  ratio,
  brief,
});

export const assets = {
  // 1. THRESHOLD lamp — main concept
  heroRender: a('THRESHOLD 조명 전체 Hero Shot (렌더링)', 'THRESHOLD lamp render: white circular light head on an aluminium profile above a circular platform holding a tomato', '4 / 3', 'assets/threshold-render.webp'),
  lampTomato: a('토마토를 올린 조명 — 과도한 힘으로 토마토가 파열되는 순간의 컨셉 렌더', 'Concept render: a tomato bursting between the light head and the platform', '1800 / 1356', 'assets/render-rupture.webp'),
  integration: a('조명과 모바일 Interface 통합 이미지 (렌더와 실제 Interface 화면을 합성)', 'Composite of the lamp render and a phone showing the Grasp screen of the interface', '16 / 10', 'assets/integration-composite.webp'),
  cmfDiffuser: a('광원 및 확산판 — 조명이 켜진 하단 확산면 클로즈업', 'Light source and diffuser: soft white diffuser surface with a glow at the centre', '4 / 3', 'assets/cmf-diffuser.webp'),
  realJoint: a('체결부 확대 — 코너 브래킷과 나사로 고정한 알루미늄 프로파일', 'Close-up of the corner bracket fastening the aluminium profiles with two screws', '4 / 3', 'assets/real-joint.webp'),

  // Midterm product (the only place the name OFFLOAD is kept)
  offloadMidterm: a('중간고사 OFFLOAD 조명 렌더링', 'Original OFFLOAD lamp render from the midterm', '4 / 5'),
  offloadFront: a('OFFLOAD 정면 사진 — 원형 광원, 프로파일, 적재판이 모두 보이는 구도', 'OFFLOAD front view', '4 / 5'),
  offloadSide: a('조명 다른 각도 렌더', 'Render of the lamp from a low angle on black: light head above, aluminium profile with corner bracket, circular platform below', '1800 / 1356', 'assets/render-angle.webp'),
  offloadDetail: a('광원과 프레임 연결부 — 광원 목 블록, 알루미늄 암, 코너 브래킷', 'Light head neck block fastened to the aluminium arm, with the corner bracket below', '842 / 595', 'assets/detail-head.webp'),
  offloadPlatform: a('압력 감지 플레이트 — 원형 적재판과 센서 결합부', 'Circular pressure-sensing plate seated in a dark ring base, close-up on black', '842 / 595', 'assets/detail-plate.webp'),
  offloadCircuit: a('배선과 제어 보드 사진', 'Wiring and control board'),
  offloadImproved: a('중간고사 이후 실제로 개선된 부분', 'Improved part after midterm'),

  // CMF renders
  cmfWhite: a('무광 화이트 하우징 클로즈업', 'Matte white housing: fine-grained warm white surface', '4 / 3', 'assets/cmf-white.webp'),
  cmfAluminium: a('알루미늄 프로파일 클로즈업', 'Aluminium profile: brushed silver metal surface', '4 / 3', 'assets/cmf-aluminium.webp'),
  cmfCircular: a('Circular Geometry — 광원과 적재판의 원형 구조 렌더링', 'Circular geometry CMF render', '1 / 1'),

  // Hardware evolution (before / after)
  improvement01Before: a('개선 01 이전 사진', 'Improvement 01 before'),
  improvement01After: a('체결부 보강 이후 사진 — 나사를 추가한 프레임과 하우징 체결부', 'Fastening reinforced with added screws between frame and housing', '4 / 3'),
  improvement02Before: a('개선 02 이전 사진', 'Improvement 02 before'),
  improvement02After: a('센서 연결 구조 개선 이후 사진 — 아두이노와 압력 센서 배선', 'Rewired Arduino and pressure sensor connections', '4 / 3'),

  // 2–4. H04 renders (SVG concept diagrams are used until renders exist)
  h04Hero: a('H04 로봇 팔이 토마토를 감싸는 Hybrid X-ray 렌더링', 'H04 manipulator grasping a tomato', '1 / 1'),
  h04FullRobot: a('H04 전체 로봇 팔 측면 렌더링', 'H04 full manipulator', '4 / 5'),
  h04Hand: a('H04 인간형 핸드 렌더링', 'H04 anthropomorphic hand', '1 / 1'),

  // Background
  background: a('대규모 온실 단지 항공 사진', 'Aerial view of a large greenhouse complex surrounded by farmland', '4 / 3', 'assets/bg-greenhouse.webp'),
  bgHandHarvest: a('손으로 토마토를 수확하는 장면', 'A hand cupping a ripe tomato on the vine in a greenhouse', '16 / 10', 'assets/bg-hand-harvest.webp'),
  bgRobotHarvester: a('시각 센서를 갖춘 토마토 수확 로봇', 'A tomato harvesting robot with vision lights next to tomato trusses', '16 / 9', 'assets/bg-robot-harvester.webp'),
  bgSoftGripper: a('토마토를 감싸는 소프트 그리퍼', 'A soft multi-finger gripper wrapped around a tomato', '1 / 1', 'assets/bg-soft-gripper.webp'),

  // 6. Interaction photos
  interactionPlace: a('실제 토마토를 적재판에 올려놓는 손', 'A hand placing a tomato on the circular platform under the light head', '2720 / 1536', 'assets/interaction-place.webp'),
  interactionPress: a('토마토 또는 적재판에 압력을 가하는 손', 'A fingertip pressing lightly on top of the tomato on the platform', '2720 / 1536', 'assets/interaction-press.webp'),
  interactionMobile: a('스마트폰으로 Interface를 보는 장면과 조명', 'A phone showing the Grasp screen of the interface beside the lamp and tomato', '2720 / 1536', 'assets/interaction-mobile.webp'),
  interactionLight: a('모바일 웹의 Station Light로 실제 조명을 켜는 장면 (화면과 조명이 함께 보이는 구도)', 'Turning the light on from the mobile interface', '4 / 5'),
  offloadFinal: a('최종 실물 사진 — 정면, 조명 켜진 상태', 'Final built lamp, front view', '4 / 5'),
  offloadTransition: a('조명 정면 렌더링 (전환 시퀀스용) — 원형 적재판이 화면 아래쪽 중앙에 오도록', 'Lamp render used for the geometry transition', '1 / 1'),
  offloadJoint: a('프레임과 베이스 블록 체결부 — 프로파일과 볼트 2개', 'Aluminium profile seated in the white base block, fixed with two bolts', '842 / 595', 'assets/detail-base.webp'),

  // Circuit & assembly documentation
  circuitDiagram: a('실제 회로도', 'Circuit diagram', '4 / 3'),
  sensorLayout: a('센서 배치 사진', 'Sensor layout', '4 / 3'),
  boardPhoto: a('보드 사진', 'Board photo', '4 / 3'),
  aiIdeation: a('AI 아이데이션 이미지', 'AI ideation sheet: pencil-style sketch of the lamp with a round light head, aluminium post and round platform, plus three smaller variants', '1760 / 2336', 'assets/ai-ideation.webp'),

  // 7. Interface screenshots (UI concepts are shown until these exist)
  uiGrasp: a('Grasp 화면 실제 스크린샷', 'Virtual Grasp Lab Grasp screen in Demo Mode, grasp complete', '390 / 844', 'assets/ui-grasp.webp'),
  uiCompression: a('Compression 화면 실제 스크린샷', 'Compression screen in Demo Mode during compression', '390 / 844', 'assets/ui-compression.webp'),
  uiAnalysis: a('Analysis 화면 실제 스크린샷', 'Analysis screen showing a recorded Demo compression experiment', '390 / 844', 'assets/ui-analysis.webp'),
} satisfies Record<string, AssetEntry>;

export type AssetKey = keyof typeof assets;

export const assetUrl = (src: string) => `${import.meta.env.BASE_URL}${src}`;
