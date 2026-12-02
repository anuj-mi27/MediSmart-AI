import { FaqSection } from '../components/home/FaqSection';
import { FeaturedDoctorsSection } from '../components/home/FeaturedDoctorsSection';
import { HeroSection } from '../components/home/HeroSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { ServicesOverview } from '../components/home/ServicesOverview';
import { TestimonialsSection } from '../components/home/TestimonialsSection';
import { WhyChooseSection } from '../components/home/WhyChooseSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('Healthcare, Made Smarter');

  return (
    <>
      <HeroSection />
      <ServicesOverview />
      <HowItWorksSection />
      <FeaturedDoctorsSection />
      <WhyChooseSection />
      <TestimonialsSection />
      <FaqSection />
    </>
  );
}
