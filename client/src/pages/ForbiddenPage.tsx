import { ShieldAlert } from 'lucide-react';
import ButtonLink from '../components/ui/ButtonLink';

export default function ForbiddenPage() {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <ShieldAlert className="h-10 w-10 text-primary" aria-hidden />
      <h1 className="mt-4 text-2xl font-bold">You don't have access to this page</h1>
      <p className="mt-2 text-muted">This area is only available to SAFAR administrators.</p>
      <ButtonLink to="/dashboard" className="mt-6">
        Back to dashboard
      </ButtonLink>
    </section>
  );
}
