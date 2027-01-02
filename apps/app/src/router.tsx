import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { RootLayout } from './layout';
import { Home } from './pages/Home';
import { Discover } from './pages/Discover';
import { Library } from './pages/Library';
import { WorldDetail } from './pages/WorldDetail';
import { Worlds } from './pages/Worlds';
import { Progress } from './pages/Progress';
import { Missions } from './pages/Missions';
import { More } from './pages/More';
import { Parent } from './pages/Parent';
import { ParentSkillDetail } from './pages/ParentSkillDetail';
import { ParentOffline } from './pages/ParentOffline';
import { Settings } from './pages/Settings';
import { Play } from './pages/Play';
import { Onboarding } from './pages/Onboarding';
import { NotFound } from './pages/NotFound';
import { PageError } from './pages/PageError';

const root = createRootRoute({ component: RootLayout, notFoundComponent: NotFound });
const index = createRoute({ getParentRoute: () => root, path: '/', component: Home });
const onboarding = createRoute({ getParentRoute: () => root, path: '/onboarding', component: Onboarding });
const discover = createRoute({ getParentRoute: () => root, path: '/discover', component: Discover });
const library = createRoute({ getParentRoute: () => root, path: '/library', component: Library });
const worlds = createRoute({ getParentRoute: () => root, path: '/worlds', component: Worlds });
const progress = createRoute({ getParentRoute: () => root, path: '/progress', component: Progress });
const world = createRoute({ getParentRoute: () => root, path: '/world/$worldId', component: WorldDetail });
const missions = createRoute({ getParentRoute: () => root, path: '/missions', component: Missions });
const more = createRoute({ getParentRoute: () => root, path: '/more', component: More });
const profile = createRoute({ getParentRoute: () => root, path: '/profile', component: More });
const parent = createRoute({ getParentRoute: () => root, path: '/parent', component: Parent });
const parentSkill = createRoute({
  getParentRoute: () => root,
  path: '/parent/skills/$skillId',
  component: ParentSkillDetail,
});
const parentOffline = createRoute({
  getParentRoute: () => root,
  path: '/parent/offline',
  component: ParentOffline,
});
const settings = createRoute({ getParentRoute: () => root, path: '/settings', component: Settings });
const play = createRoute({
  getParentRoute: () => root,
  path: '/play/$gameId',
  component: Play,
  validateSearch: (search: Record<string, unknown>): { trailWorld?: string } =>
    typeof search.trailWorld === 'string' ? { trailWorld: search.trailWorld } : {},
});

const useMemoryHistory = Boolean(
  (globalThis as typeof globalThis & { __APRINCAR_E2E_MEMORY__?: boolean }).__APRINCAR_E2E_MEMORY__,
);

// A game opened by its address has no page behind it: Back would leave without asking and lose a drawing.
if (!useMemoryHistory && window.history.state?.__TSR_index === undefined) {
  const { pathname, href } = window.location;
  if (pathname.startsWith(`${import.meta.env.BASE_URL}play/`)) {
    const entry = (index: number) => {
      const key = Math.random().toString(36).slice(2, 9);
      return { key, __TSR_key: key, __TSR_index: index };
    };
    window.history.replaceState(entry(0), '', import.meta.env.BASE_URL);
    window.history.pushState(entry(1), '', href);
  }
}

export const router = createRouter({
  basepath: import.meta.env.BASE_URL,
  defaultErrorComponent: PageError,
  routeTree: root.addChildren([
    index,
    onboarding,
    discover,
    library,
    worlds,
    progress,
    world,
    missions,
    more,
    profile,
    parent,
    parentSkill,
    parentOffline,
    settings,
    play,
  ]),
  ...(useMemoryHistory ? { history: createMemoryHistory({ initialEntries: ['/'] }) } : {}),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
