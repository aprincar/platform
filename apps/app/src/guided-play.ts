import { useEffect, useState } from 'react';

export interface GuidedActivity {
  id: string;
  title: string;
  ideas: Array<{ text: string; observe: string; help?: string }>;
  help: string[];
  access?: string;
  mission?: { title: string; text: string };
}

export interface GuidedCollection {
  id: string;
  title: string;
  ages: [number, number];
  care: string;
  activities: GuidedActivity[];
}

/** Cards an adult leads. The build only includes collections with a signed review. */
export function useGuidedPlay(age?: number): GuidedCollection | undefined {
  const [collections, setCollections] = useState<GuidedCollection[]>([]);
  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.BASE_URL}guided.json`)
      .then((response) => response.json())
      .then((data) => {
        if (active && data.version === 1) setCollections(data.collections);
      })
      // The missions on this page do not depend on these cards.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return collections.find(({ ages: [min, max] }) => age !== undefined && age >= min && age <= max);
}
