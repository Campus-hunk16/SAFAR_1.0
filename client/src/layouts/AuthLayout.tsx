import { Link, Outlet } from 'react-router-dom';
import { Compass, HeartHandshake, Sparkles } from 'lucide-react';
import Logo from '../components/Logo';

const points = [
  { icon: Sparkles, text: 'Itineraries shaped around your mood, budget and pace' },
  { icon: Compass, text: 'Destinations matched to the kind of traveller you are' },
  { icon: HeartHandshake, text: 'Shivi, a calm AI companion for every step of the trip' },
];

/** Split layout for login / signup / password pages. */
export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-primary p-10 text-white lg:flex lg:flex-col">
        <div aria-hidden className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-[#6d5fe0]/50 blur-3xl" />
        <Link to="/" className="relative inline-flex w-fit" aria-label="SAFAR home">
          <Logo variant="white" size="lg" />
        </Link>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-bold text-white">Your AI Travel Companion for Every Solo Adventure.</h2>
          <p className="mt-3 text-white/80">Making solo travel feel easy, personal, and less lonely.</p>
          <ul className="mt-8 space-y-4">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-white/90">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-8">
        <Link to="/" className="mb-8 lg:hidden" aria-label="SAFAR home">
          <Logo />
        </Link>
        <div className="m-auto w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
