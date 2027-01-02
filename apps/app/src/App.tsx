import { useEffect } from 'react';
import { RouterContextProvider, RouterProvider } from '@tanstack/react-router';
import { Center, Loader } from '@mantine/core';
import { useAppStore } from './app-store';
import { ParentGate } from './components/ParentGate';
import { Onboarding } from './pages/Onboarding';
import { router } from './router';
export function App() {
  const { profile, loading } = useAppStore();
  useEffect(() => {
    // Erasing the last profile unmounts the router. Do not reopen its game
    // when a responsible adult sets up a new child, possibly in another tab.
    if (!loading && !profile && router.state.location.pathname.startsWith('/play/')) {
      void router.navigate({ to: '/', replace: true, ignoreBlocker: true });
    }
  }, [loading, profile]);
  if (loading)
    return (
      <Center h="100vh">
        <Loader role="status" aria-label="Abrindo o Aprincar…" />
      </Center>
    );
  if (!profile)
    return (
      <RouterContextProvider router={router}>
        <ParentGate initialSetup>
          <Onboarding />
        </ParentGate>
      </RouterContextProvider>
    );
  return <RouterProvider router={router} />;
}
