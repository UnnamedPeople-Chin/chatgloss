import { isValidAvatarDataUrl } from '../../shared/storage';

const DEFAULT_AVATAR_SIZE = 64;

function findAvatarMedia(containerOrMedia: Element | null): HTMLImageElement | HTMLCanvasElement | null {
  if (!containerOrMedia) return null;
  if (containerOrMedia instanceof HTMLImageElement || containerOrMedia instanceof HTMLCanvasElement) {
    return containerOrMedia;
  }
  const img = containerOrMedia.querySelector<HTMLImageElement>('img');
  if (img) return img;
  return containerOrMedia.querySelector<HTMLCanvasElement>('canvas');
}

function drawCroppedAvatar(
  source: HTMLImageElement | HTMLCanvasElement,
  srcWidth: number,
  srcHeight: number,
  size: number,
): string | null {
  if (srcWidth < 16 || srcHeight < 16 || typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const crop = Math.min(srcWidth, srcHeight);
    const sx = Math.floor((srcWidth - crop) / 2);
    const sy = Math.floor((srcHeight - crop) / 2);
    ctx.drawImage(source, sx, sy, crop, crop, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.78);
    if (isValidAvatarDataUrl(webp)) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', 0.8);
    if (isValidAvatarDataUrl(jpeg)) return jpeg;
    return null;
  } catch {
    // Tainted canvas or unsupported headless renderer -> fall back cleanly to monograms.
    return null;
  }
}

export function captureAvatarDataUrl(
  containerOrMedia: Element | null,
  size = DEFAULT_AVATAR_SIZE,
): string | null {
  const media = findAvatarMedia(containerOrMedia);
  if (!media) return null;

  if (media instanceof HTMLImageElement) {
    if (!media.complete) return null;
    return drawCroppedAvatar(media, media.naturalWidth, media.naturalHeight, size);
  }
  return drawCroppedAvatar(media, media.width, media.height, size);
}

export async function captureAvatarDataUrlAsync(
  containerOrMedia: Element | null,
  size = DEFAULT_AVATAR_SIZE,
): Promise<string | null> {
  const direct = captureAvatarDataUrl(containerOrMedia, size);
  if (direct) return direct;

  const media = findAvatarMedia(containerOrMedia);
  if (!(media instanceof HTMLImageElement)) return null;
  const src = media.currentSrc || media.src || '';
  if (!/^https?:\/\//i.test(src) || typeof Image === 'undefined') return null;

  return new Promise<string | null>((resolve) => {
    const probe = new Image();
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 2500);
    probe.crossOrigin = 'anonymous';
    probe.onload = () => finish(drawCroppedAvatar(probe, probe.naturalWidth, probe.naturalHeight, size));
    probe.onerror = () => finish(null);
    probe.src = src;
  });
}
