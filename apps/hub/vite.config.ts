import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  build: { license: { fileName: 'THIRD-PARTY.txt' } },
  plugins: [react()],
});
