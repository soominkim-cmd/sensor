import { useEffect } from 'react';
import { HeroSection } from '../sections/HeroSection';
import { BackgroundChapter } from '../sections/BackgroundChapter';
import { project } from '../config/project';
import { ConceptSection } from '../sections/ConceptSection';
import { HardwareSection } from '../sections/HardwareSection';
import { TactileHandSection } from '../sections/TactileHandSection';
import { SoftwareSection } from '../sections/SoftwareSection';
import { ArchitectureSection } from '../sections/ArchitectureSection';
import { ExperienceSection } from '../sections/ExperienceSection';
import '../styles/overview.css';
import { Chapter, ChapterNav } from '../components/Chapter';
import { CHAPTERS } from '../config/chapters';

export function OverviewPage() {
  useEffect(() => {
    document.title = `${project.name} — The Intelligence of Touch`;
  }, []);
  const [c1, c2, c3, c4, c5, c6, c7, c8] = CHAPTERS;
  return (
    <>
      <ChapterNav />
      <Chapter ch={c1} opener={false}>
        <HeroSection />
      </Chapter>
      <Chapter ch={c2}>
        <BackgroundChapter />
      </Chapter>
      <Chapter ch={c3}>
        <ConceptSection />
      </Chapter>
      <Chapter ch={c4}>
        <HardwareSection />
      </Chapter>
      <Chapter ch={c5}>
        <TactileHandSection />
      </Chapter>
      <Chapter ch={c6}>
        <SoftwareSection />
      </Chapter>
      <Chapter ch={c7}>
        <ArchitectureSection />
      </Chapter>
      <Chapter ch={c8}>
        <ExperienceSection />
      </Chapter>
    </>
  );
}
