import type { Opportunity } from '@jot/shared';
import { createContext, useContext } from 'react';

// Plays the celebration for an accepted opportunity (feature 015). The layout provides it, so
// the stage menu, the trophy card and the opportunity's page can all start one.
export const CelebrationContext = createContext<(opportunity: Opportunity) => void>(() => {});

export const useCelebrate = () => useContext(CelebrationContext);
