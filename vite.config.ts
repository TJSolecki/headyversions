import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base works seamlessly on GitHub Pages subpaths (/headyversions/), localhost, and static previews
export default defineConfig({
  base: './',
  plugins: [react()],
})
