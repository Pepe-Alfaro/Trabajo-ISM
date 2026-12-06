import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { getVisibility } from './api';
import { useIncomingRequests } from './hooks/useIncomingRequests';
import type { TrainingRequestItem } from './types';

type CommunityContextValue = {
  isVisible: boolean;
  setVisible: (visible: boolean) => void;
  incomingCount: number;
  incomingRequests: TrainingRequestItem[];
  reloadIncomingRequests: () => Promise<void>;
};

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [isVisible, setIsVisible] = useState(false);
  const { count, requests, reload } = useIncomingRequests(isVisible);

  const syncInitialVisibility = useCallback(async () => {
    try {
      const status = await getVisibility();
      setIsVisible(status.visible);
    } catch {
      // Mantiene false si no hay conexión o sesión lista
    }
  }, []);

  useEffect(() => {
    void syncInitialVisibility();
  }, [syncInitialVisibility]);

  return (
    <CommunityContext.Provider
      value={{
        isVisible,
        setVisible: setIsVisible,
        incomingCount: count,
        incomingRequests: requests,
        reloadIncomingRequests: reload,
      }}
    >
      {children}
    </CommunityContext.Provider>
  );
}

export function useCommunity(): CommunityContextValue {
  const ctx = useContext(CommunityContext);
  if (!ctx) {
    throw new Error('useCommunity debe usarse dentro de CommunityProvider');
  }
  return ctx;
}

export function useOptionalCommunity(): CommunityContextValue | null {
  return useContext(CommunityContext);
}
