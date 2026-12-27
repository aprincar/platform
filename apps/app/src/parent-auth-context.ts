import { createContext, useContext } from 'react';

// An authorization is bound to the credential that was verified.
export const ParentAuthContext = createContext<string | null>(null);
export function useParentAuthorization() {
  return useContext(ParentAuthContext);
}
