export function readPngDimensions(pngBuf: Buffer): { width: number; height: number };
export function generateStoreAssets(opts?: {
  qaSheetOut?: string | null;
}): Promise<Array<{ file: string; width: number; height: number }>>;
