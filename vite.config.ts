import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import yaml from '@rollup/plugin-yaml'
import { load } from 'js-yaml'
import { readFileSync } from 'fs'
import path from 'path'
import { validateRelationships } from './src/utils/relationships'
import type { ChronologyData } from './src/types'

// Fails `vite build` when relationship data references unknown types or people.
function validateRelationshipData(): Plugin {
  return {
    name: 'validate-relationship-data',
    apply: 'build',
    buildStart() {
      const people = ['biblical', 'secular', 'theocratic'].flatMap(f => {
        const data = load(readFileSync(path.resolve(__dirname, `src/data/${f}.yml`), 'utf8')) as ChronologyData
        return data.people ?? []
      })
      const errors = validateRelationships(people)
      if (errors.length) this.error(`Invalid relationship data:\n  ${errors.join('\n  ')}`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), yaml(), validateRelationshipData()],
  base: '/timeline/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
