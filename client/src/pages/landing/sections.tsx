import {
  ArrowRight,
  BookOpen,
  Bot,
  Compass,
  Flag,
  HeartHandshake,
  Layers,
  ListChecks,
  MessageCircleHeart,
  Quote,
  Route,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  Users,
  Wallet,
} from 'lucide-react';
import ButtonLink from '../../components/ui/ButtonLink';
import SectionHeading from './SectionHeading';
import { useAuth } from '../../hooks/useAuth';

const problems = [
  { icon: Layers, title: 'Too many apps', text: 'Ideas, itineraries, budgets and packing usually live in five different places.' },
  { icon: Compass, title: 'Generic advice', text: 'Most recommendations ignore how you like to travel, what you can spend and how you feel.' },
  { icon: HeartHandshake, title: 'Feeling alone', text: 'Travelling solo can feel uncertain. A calm companion makes a big difference.' },
];

export function About() {
  return (
    <section id="about" className="py-16 sm:py-20">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:items-center">
        <SectionHeading
          align="left"
          eyebrow="About SAFAR"
          title="Solo travel, without the overwhelm"
          description="SAFAR is built only for people who travel alone. It combines practical planning with a little emotional comfort, so you spend less time juggling tabs and more time looking forward to the trip."
        />
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {problems.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-card border border-line bg-white p-5 shadow-soft">
              <Icon className="h-6 w-6 text-primary" aria-hidden />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const features = [
  { icon: Route, title: 'AI itineraries', text: 'Day-by-day plans shaped by your budget, mood, pace and interests — never overloaded.' },
  { icon: Bot, title: 'Shivi, your companion', text: 'Ask questions, tweak plans or just talk through nerves before a trip.' },
  { icon: Compass, title: 'Discover destinations', text: 'Filter by budget, personality, category and interests to find your kind of place.' },
  { icon: Wallet, title: 'Budget planner', text: 'Plan allocations and track real expenses in rupees, category by category.' },
  { icon: ListChecks, title: 'Smart packing lists', text: 'Checklists built for your destination, duration and activities.' },
  { icon: BookOpen, title: 'Travel journal', text: 'Keep a private record of the places and moments that mattered.' },
];

export function Features() {
  return (
    <section id="features" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Features"
          title="Everything your solo trip needs, in one place"
          description="From the first spark of an idea to the last evening of the trip."
        />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="group rounded-card border border-line bg-lavender/60 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:bg-white hover:shadow-lift"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-white transition-transform group-hover:scale-105">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const steps = [
  { title: 'Tell us how you travel', text: 'Pick your travel personality, interests, budget and pace in under a minute.' },
  { title: 'Find your destination', text: 'Browse places that match you, or bring your own idea.' },
  { title: 'Generate your plan', text: 'SAFAR creates a realistic itinerary, budget and packing list for your trip.' },
  { title: 'Travel with Shivi', text: 'Adjust plans on the go and get calm, practical help whenever you need it.' },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="How SAFAR works" title="From “maybe someday” to a real plan in four steps" />
        <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-card border border-line bg-white p-6 shadow-soft">
              <span className="font-display text-3xl font-extrabold text-primary-200">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const reasons = [
  { icon: UserRoundCheck, title: 'Made for one', text: 'Every feature assumes you are travelling alone — budgets, tips and plans included.' },
  { icon: Sparkles, title: 'Personal, not generic', text: 'Recommendations follow your personality and preferences, not what is trending.' },
  { icon: Wallet, title: 'Honest about money', text: 'Costs are clearly labelled as estimates. No hidden bookings, no upselling.' },
  { icon: ShieldCheck, title: 'Your data stays yours', text: 'Secure accounts, private trips and no contact details shared without your choice.' },
];

export function WhyChoose() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.3fr] lg:items-center">
        <SectionHeading
          align="left"
          eyebrow="Why choose SAFAR"
          title="A companion, not another booking site"
          description="SAFAR doesn’t sell flights or hotels. It exists to help you plan well and feel confident travelling on your own."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {reasons.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3 rounded-card border border-line p-5">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const communityPoints = [
  { icon: MessageCircleHeart, text: 'Share experiences, tips and honest recommendations with fellow solo travellers.' },
  { icon: Users, text: 'Join small, temporary travel circles around one activity — a photo walk, a cafe trail, a weekend trek.' },
  { icon: ShieldCheck, text: 'Participation is always voluntary. Your contact details are never shared for you.' },
  { icon: Flag, text: 'Report or block anyone, any time. Every report is reviewed by our moderators.' },
];

export function Community() {
  return (
    <section id="community" className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-[1.75rem] bg-ink p-8 text-white sm:p-12">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-sm font-semibold tracking-wide text-primary-200 uppercase">Community</p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Travel alone, without feeling alone</h2>
              <p className="mt-3 text-white/70">
                A moderated space for solo travellers to swap stories and occasionally explore together — focused on travel,
                built with safety first. It is not a dating app or a public group chat.
              </p>
            </div>
            <ul className="space-y-4">
              {communityPoints.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3 text-sm text-white/85">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="pt-2">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Illustrative only — replaced by real feedback once users submit it. */
const sampleStories = [
  {
    quote: 'I had been putting off my first solo trip for years. Having the days laid out calmly made it feel doable.',
    name: 'Sample traveller',
    trip: 'First solo trip · Udaipur',
  },
  {
    quote: 'I liked that the budget was in rupees and clearly marked as an estimate, so I could plan honestly.',
    name: 'Sample traveller',
    trip: 'Weekend trip · Pondicherry',
  },
  {
    quote: 'Talking through the plan the night before helped with the nerves more than I expected.',
    name: 'Sample traveller',
    trip: 'Trek · McLeod Ganj',
  },
];

export function Testimonials() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="Stories" title="What we hope solo travellers will say" />
        <p className="mx-auto mt-3 w-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
          Sample content — illustrative examples, not real reviews. Real feedback will appear here.
        </p>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {sampleStories.map((s) => (
            <figure key={s.trip} className="flex flex-col rounded-card border border-dashed border-line bg-lavender/50 p-6">
              <Quote className="h-6 w-6 text-primary-200" aria-hidden />
              <blockquote className="mt-3 flex-1 text-sm text-ink/85">“{s.quote}”</blockquote>
              <figcaption className="mt-4 text-xs text-muted">
                <span className="font-semibold text-ink">{s.name}</span> · {s.trip}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  const { status } = useAuth();
  const signedIn = status === 'authenticated';
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[1.75rem] bg-primary px-6 py-12 text-center text-white sm:px-12">
          <div aria-hidden className="absolute -top-20 -left-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="absolute -right-16 -bottom-24 h-72 w-72 rounded-full bg-[#6d5fe0] blur-3xl" />
          <h2 className="relative text-2xl font-bold text-white sm:text-3xl">Your next solo adventure starts here</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-white/80">
            Create a free account, tell SAFAR how you like to travel, and start planning a trip that feels like yours.
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink to={signedIn ? '/dashboard' : '/signup'} size="lg" className="bg-white !text-primary hover:bg-primary-50">
              {signedIn ? 'Go to your dashboard' : 'Start Your Journey'} <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
            {!signedIn && (
              <ButtonLink to="/login" size="lg" variant="light">
                I already have an account
              </ButtonLink>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
