import type { Plugin } from 'vite';

export function pagePolicy(path: string): Promise<string>;
export function pagePolicyPlugin(path: string): Plugin;
