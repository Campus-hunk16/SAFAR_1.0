import Hero from './landing/Hero';
import PopularDestinations from './landing/PopularDestinations';
import { About, Community, Features, FinalCta, HowItWorks, Testimonials, WhyChoose } from './landing/sections';

/** Public landing page. */
export default function HomePage() {
  return (
    <>
      <Hero />
      <About />
      <Features />
      <PopularDestinations />
      <HowItWorks />
      <WhyChoose />
      <Community />
      <Testimonials />
      <FinalCta />
    </>
  );
}
