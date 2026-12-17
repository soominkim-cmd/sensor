/**
 * Single source of truth for URLs, links and real implementation status.
 * Update these values as the project progresses — the Overview reads them
 * and only shows QR codes, links and "verified" states when they are set.
 */

export type ToolStatus = 'planned' | 'in-progress' | 'working';

export interface ToolEntry {
  name: string;
  role: string;
  status: ToolStatus;
  /** Feature this tool is actually used for, once verified. */
  usedIn?: string;
}

export const project = {
  /** Project name — managed here until it is final. */
  name: 'THRESHOLD',
  subtitle: 'Virtual Prototyping for Agricultural Robotics',
  tagline: 'Between Contact and Damage.',
  concept: '농업 로봇의 비손상 파지를 탐색하는 촉각 기반 가상 프로토타이핑 시스템.',
  meaning: '안정적인 파지와 물체의 손상 사이에 존재하는 힘의 임계점.',
  /** Robot model name. */
  model: 'Allegro Hand V5 Sense',
  /** Short label next to the wordmark in the Interface header. */
  modelShort: 'Allegro',
  /** The midterm lamp's name — used only in the product evolution. */
  midtermName: 'OFFLOAD',
  software: 'Virtual Grasp Lab',
  course: 'Design Prototyping',
  school: 'Korea University',
  track: 'Track B',
  year: 2026,
  /** Student names — leave empty until provided. */
  authors: [] as string[],

  /**
   * Deployed Interface URL (e.g. https://<user>.github.io/<repo>/#/interface).
   * Set it here (or with VITE_DEPLOYED_INTERFACE_URL at build time).
   * When empty, no QR code is rendered anywhere on the site.
   */
  /** The Overview, relative to the Interface page (/interface/ → /). */
  overviewUrl: (import.meta.env.VITE_OVERVIEW_URL as string | undefined) || '../',
  deployedInterfaceUrl: (import.meta.env.VITE_DEPLOYED_INTERFACE_URL as string | undefined) || (null as string | null),

  /** GitHub repository URL. When null, the link is shown as pending. */
  githubUrl: (import.meta.env.VITE_GITHUB_URL as string | undefined) || (null as string | null),

  /** Real hardware connection has not been implemented in this build. */
  hardware: {
    connectionImplemented: false,
    boardModel: null as string | null,
    protocol: null as string | null,
  },

  /** Hardware improvements since midterm. */
  improvements: [
    {
      id: '01',
      title: 'Structural Reinforcement',
      subtitle: '체결부 보강',
      description: '기존 체결부에 나사를 추가하여 프레임과 하우징의 고정력을 높이고 구조적 안정성을 강화했습니다.',
    },
    {
      id: '02',
      title: 'Circuit Refinement',
      subtitle: '센서 연결 구조 개선',
      description: '아두이노와 압력 센서의 핀 연결 및 배선 구성을 재정리하여 가상 인터페이스와 연동할 수 있도록 개선했습니다.',
    },
  ],

  tools: [
    { name: 'GitHub', role: '소스 코드 관리와 저장소, 배포 페이지 호스팅에 사용합니다.', status: 'in-progress' },
    { name: 'Python', role: '보드와 웹 사이의 센서 데이터 전달을 맡습니다.', status: 'planned' },
    { name: 'Supabase', role: '센서 데이터 전달과 실험 기록 저장을 맡습니다.', status: 'planned' },
  ] as ToolEntry[],
} as const;

export const references = [
  {
    id: 'R01',
    title:
      'An integrated tomato harvesting framework using a hybrid soft-rigid gripper with semantic segmentation and keypoint detection',
    authors: 'Ansari S., Gohil M. K., Maeda Y., Bhattacharya B.',
    venue: 'Scientific Reports 16, 16770',
    month: 'April 2026',
    year: 2026,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13223203/',
    doi: '10.1038/s41598-026-42227-2',
    licence: 'CC BY 4.0',
  },
  {
    id: 'R02',
    title: 'Soft grasping mechanism of human fingers for tomato-picking bionic robots',
    authors: '',
    venue: 'Computers and Electronics in Agriculture 182, 106010',
    month: '2021',
    year: 2021,
    url: 'https://doi.org/10.1016/j.compag.2021.106010',
    doi: '10.1016/j.compag.2021.106010',
    licence: '',
  },
  {
    id: 'R03',
    // Title not verified (publisher page could not be read); described by topic only.
    title: '',
    authors: '',
    venue: 'ScienceDirect, pii S0925521426005715',
    month: '',
    year: 2026,
    url: 'https://www.sciencedirect.com/science/article/pii/S0925521426005715',
    doi: '',
    licence: '',
  },
] as const;
