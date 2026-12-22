import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error plain JS build script
import { boldIllustrations } from './scripts/bold-illustrations.mjs'

// Generates public/illustrations-bold before dev or build (see scripts/bold-illustrations.mjs).
const bold = { name: 'bold-illustrations', config: () => void boldIllustrations(process.cwd()) }

export default defineConfig({ plugins: [react(), bold] })
