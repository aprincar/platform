import { RouterProvider } from '@tanstack/react-router';
import { Center, Loader } from '@mantine/core';
import { useAppStore } from './app-store';
import { ParentGate } from './components/ParentGate';
import { Onboarding } from './pages/Onboarding';
import { router } from './router';
export function App() {
  const { profile, loading } = useAppStore();
  if (loading)
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  if (!profile)
    return (
      <ParentGate initialSetup>
        <Onboarding />
      </ParentGate>
    );
  return <RouterProvider router={router} />;
}
