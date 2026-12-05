import Spinner from './Spinner';

export default function FullPageLoader({ label = 'Loading SAFAR' }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Spinner label={label} className="h-7 w-7" />
    </div>
  );
}
