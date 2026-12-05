import { ArrowRight, Compass, HeartHandshake, Sparkles } from 'lucide-react';
import ButtonLink from '../../components/ui/ButtonLink';
import { useAuth } from '../../hooks/useAuth';

/** Verified Wikimedia Commons photo (also used for McLeod Ganj in the catalogue). */
const HERO_IMAGE = {
  url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/McLeod_Ganj_Dharamkot_Dharmsala_Himachal_Pradesh_India_April_2014.jpg/1280px-McLeod_Ganj_Dharamkot_Dharmsala_Himachal_Pradesh_India_April_2014.jpg',
  alt: 'A solo hiker standing on a ridge above McLeod Ganj, looking out at snow-capped Himalayan peaks',
  credit: 'Rignam Wangkhang · CC BY 2.0 · Wikimedia Commons',
};

export default function Hero() {
  const { status } = useAuth();
  const signedIn = status === 'authenticated';

  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="absolute -top-40 -right-40 h-[28rem] w-[28rem] rounded-full bg-primary-200/50 blur-3xl" />
      <div aria-hidden className="absolute top-60 -left-32 h-80 w-80 rounded-full bg-primary-100 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-24">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-primary-200 bg-white px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> AI-powered solo travel planning
          </p>
          <h1 className="mt-5 text-4xl leading-[1.1] font-extrabold sm:text-5xl">
            Your AI Travel Companion for Every <span className="text-primary">Solo Adventure.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted sm:text-lg">
            SAFAR brings destination ideas, personalised itineraries, budgets and packing lists into one calm place — with
            Shivi, a friendly AI companion who understands your trip and helps solo travel feel easy, personal and less
            lonely.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to={signedIn ? '/dashboard' : '/signup'} size="lg">
              Start Your Journey <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
            <ButtonLink to="/discover" size="lg" variant="secondary">
              <Compass className="h-4 w-4" aria-hidden /> Explore Destinations
            </ButtonLink>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <li className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden /> Built for travelling alone
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden /> Budgets in ₹ INR
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden /> Free to start
            </li>
          </ul>
        </div>

        <figure className="relative">
          <div className="overflow-hidden rounded-[1.75rem] border border-white shadow-lift ring-1 ring-line">
            <img
              src={HERO_IMAGE.url}
              alt={HERO_IMAGE.alt}
              className="aspect-[4/3] w-full object-cover sm:aspect-[5/4]"
              fetchPriority="high"
            />
          </div>
          <div className="absolute -bottom-5 left-4 flex max-w-[16rem] items-center gap-3 rounded-2xl border border-line bg-white/95 p-3 shadow-lift backdrop-blur sm:-left-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
              <HeartHandshake className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-xs text-muted">
              <span className="block text-sm font-semibold text-ink">Meet Shivi</span>
              Your calm AI companion, from first idea to last day.
            </p>
          </div>
          <figcaption className="mt-8 text-right text-[10px] text-muted/80">Photo: {HERO_IMAGE.credit}</figcaption>
        </figure>
      </div>
    </section>
  );
}
