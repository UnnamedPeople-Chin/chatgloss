export interface ZipEntryInput {
  name: string;
  data: Buffer;
}

export function buildZipBuffer(entries: ZipEntryInput[]): Buffer;
export function collectFilesRecursive(
  rootDir: string,
  ignoreFn?: (relPosix: string) => boolean,
  basePrefix?: string,
): ZipEntryInput[];
export function validateStoreManifest(
  target: 'chrome' | 'firefox',
  distDir: string,
  expectedVersion: string,
): Record<string, any>;
export function runPackage(opts?: {
  skipBuild?: boolean;
}): Array<{ file: string; bytes: number; sha256: string }>;
