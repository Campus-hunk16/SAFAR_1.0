import { useAuth } from '../hooks/useAuth';
import AppLayout from './AppLayout';
import PublicLayout from './PublicLayout';
import FullPageLoader from '../components/ui/FullPageLoader';

/**
 * For pages anyone can browse (Discover, destination details): signed-in users
 * see the app shell, visitors see the public site chrome.
 */
export default function AdaptiveLayout() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  return status === 'authenticated' ? <AppLayout /> : <PublicLayout contained />;
}
