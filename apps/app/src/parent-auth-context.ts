import { createContext, useContext } from 'react';

// An authorization is bound to the credential that was verified.
export const ParentAuthContext = createContext<string | null>(null);
export function useParentAuthorization() {
  return useContext(ParentAuthContext);
}

/**
 * Phones cover the page while the adult picks a file, and a covered page locks
 * the gate. The gate skips that one lock; its time limit still applies.
 */
export const filePicker = { open: false };
