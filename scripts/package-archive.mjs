import fs from 'node:fs';
import path from 'node:path';

export function resolvePackageArchive(repoRoot, configured = process.env.BLUEPRINT_LENS_PACKAGE_ARCHIVE) {
  const value = typeof configured === 'string' ? configured.trim() : '';
  const archive = value ? path.resolve(value) : path.join(repoRoot, 'blueprint-lens.zip');
  const entry = fs.statSync(archive, { throwIfNoEntry: false });
  if (!entry) {
    throw new Error(`Package archive does not exist: ${archive}`);
  }
  if (!entry.isFile()) {
    throw new Error(`Package archive is not a file: ${archive}`);
  }
  return archive;
}
