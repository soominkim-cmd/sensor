import { project } from './project';

/** Overview chapters — the presentation order for the final review. */
export const CHAPTERS = [
  { id: 'ch-1', no: '01', title: project.name, summary: '압력 센서 기반 조명, 가상 로봇, 모바일 UI를 연결한 Virtual Prototyping System입니다.' },
  { id: 'ch-2', no: '02', title: 'The Intelligence of Touch', summary: '수확 자동화가 필요한 이유와 토마토 파지 연구를 살펴보고, 이 프로젝트의 질문을 정리합니다.' },
  { id: 'ch-3', no: '03', title: 'Design Philosophy', summary: '세 가지 키워드와, 힘을 선과 점으로 보여주는 시각 언어를 정의합니다.' },
  { id: 'ch-4', no: '04', title: 'Physical Interface', summary: '중간고사 OFFLOAD에서 이어진 조명의 발전 과정, 주요 이미지, 상호작용, CMF, 디테일, 하드웨어 개선점입니다.' },
  { id: 'ch-5', no: '05', title: 'Robotic Architecture', summary: 'Wonik Robotics의 상용 로봇 핸드 Allegro Hand V5 Sense의 구조입니다.' },
  { id: 'ch-6', no: '06', title: 'Virtual Grasp Lab', summary: '조명 위의 물리 입력으로 모바일 웹의 가상 실험을 실행합니다.' },
  { id: 'ch-7', no: '07', title: 'System & Design', summary: '회로, 통신, 사용한 툴, 그리고 Overview와 Interface가 공유하는 디자인 시스템입니다.' },
  { id: 'ch-8', no: '08', title: 'Experience THRESHOLD', summary: '통합 시스템을 직접 체험하는 모바일 인터페이스와 프로젝트 정보입니다.' },
] as const;

/**
 * Geometry transition (Physical Interface → Robotic Architecture).
 * Positions are in % of the square stage, measured on the OFFLOAD render
 * (asset `offloadTransition`). Adjust once the real render is placed.
 */
export const TRANSITION_GEOMETRY = {
  platform: { x: 50, y: 80, rx: 22, ry: 6 },
  lightHead: { x: 50, y: 18, rx: 16, ry: 5 },
  sensor: { x: 50, y: 86, w: 10, h: 3 },
};
