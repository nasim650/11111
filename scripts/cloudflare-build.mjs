// Run in a disposable Workers Builds checkout. Do not migrate the production database.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'

const run = (bin, ...args) => execFileSync(bin, args, { stdio: 'inherit' })
const prismaVersion = JSON.parse(readFileSync('node_modules/@prisma/client/package.json', 'utf8')).version
const saved = new Map()
function stage(file, data) {
  saved.set(file, existsSync(file) ? readFileSync(file) : null)
  writeFileSync(file, data)
}
process.env.CHECKPOINT_DISABLE = '1'
process.env.NEXT_TELEMETRY_DISABLED = '1'
process.env.PRISMA_SKIP_POSTINSTALL_GENERATE = '1'
run('npm', 'install', '--no-save', '--no-audit', '--no-fund', '--legacy-peer-deps',
  'wrangler@4', '@opennextjs/cloudflare@1', '@prisma/adapter-pg@' + prismaVersion, 'pg@8')
try {
  stage('open-next.config.ts', "import { defineCloudflareConfig } from '@opennextjs/cloudflare'\nexport default defineCloudflareConfig({})\n")
  // Workers cannot load the native Rust query engine. Use Prisma's JS engine.
  stage('prisma/schema.prisma', readFileSync('prisma/schema.prisma','utf8')
    .replace('generator client {', 'generator client {\n  engineType = "client"'))
  stage('src/lib/db.ts', `import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

// Release connections at the end of each query/transaction across Worker requests.
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  maxUses: 1,
  connectionTimeoutMillis: 10000,
})
export const db = new PrismaClient({adapter})
`)
  run('node', 'node_modules/prisma/build/index.js', 'generate')
  run('node', 'node_modules/next/dist/bin/next', 'build', '--webpack')
  run('node_modules/.bin/opennextjs-cloudflare', 'build', '--skipNextBuild')
} finally {
  for (const [file, original] of saved) {
    if (original === null) rmSync(file, {force:true})
    else writeFileSync(file, original)
  }
}
