import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative asset paths, so the build works under any path (GitHub Pages uses /<repository>/).
export default defineConfig({ base: './', plugins: [react()] });
