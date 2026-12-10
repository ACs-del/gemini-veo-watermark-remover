#!/usr/bin/env node
/**
 * Package the Chrome extension into dist/pictx-extension-v{version}.zip
 */

import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const pkgRoot = join(__dirname, '..')
const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'))
const version = pkg.version
const distDir = join(pkgRoot, 'dist')
const outPath = join(distDir, `pictx-extension-v${version}.zip`)
const extensionDir = join(pkgRoot, 'src', 'extension')

mkdirSync(distDir, { recursive: true })
rmSync(outPath, { force: true })

const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = (Resolve-Path '.').Path
$dst = '${outPath.replace(/'/g, "''")}'
$zip = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem -File -Recurse | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length + 1).Replace([char]92, [char]47)
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}
`.trim()

const result = process.platform === 'win32'
  ? spawnSync(
      'powershell',
      ['-NoProfile', '-Command', psScript],
      { cwd: extensionDir, stdio: 'inherit' },
    )
  : spawnSync(
      'zip',
      ['-r', outPath, '.'],
      { cwd: extensionDir, stdio: 'inherit' },
    )

if (result.status !== 0) {
  console.error('Failed to create extension zip.')
  process.exit(result.status ?? 1)
}

console.log(`Extension packaged: ${outPath}`)
