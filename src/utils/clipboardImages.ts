import type { AttachedImage } from '../types/agent';
import { parseImageDataUrl } from './messageFormatting';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function readImageFileAsAttachment(file: File): Promise<AttachedImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Only image files can be attached.'));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error('Image exceeds 4 MB limit. Paste a smaller image.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseImageDataUrl(dataUrl);
      if (!parsed) {
        reject(new Error('Unsupported image format. Use PNG, JPEG, WebP, or GIF.'));
        return;
      }
      resolve({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || 'pasted-image.png',
        mimeType: parsed.mimeType,
        dataUrl,
        base64: parsed.base64,
      });
    };
    reader.onerror = () => reject(new Error('Unable to read image from clipboard.'));
    reader.readAsDataURL(file);
  });
}

export async function extractImagesFromClipboardData(
  clipboardData: DataTransfer | null
): Promise<AttachedImage[]> {
  if (!clipboardData) return [];

  const files: File[] = [];
  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  } else if (clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const f = clipboardData.files[i];
      if (f.type.startsWith('image/')) files.push(f);
    }
  }

  const results: AttachedImage[] = [];
  for (const file of files.slice(0, 3)) {
    const attached = await readImageFileAsAttachment(file);
    results.push(attached);
  }
  return results;
}

/**
 * Copies any image URL/data-URL to the system clipboard as image/png using ClipboardItem.
 */
export async function copyImageToClipboard(imageUrl: string): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Clipboard image copy is not supported in this browser.');
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image for copying.'));
    img.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width || 512;
  canvas.height = img.naturalHeight || img.height || 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.drawImage(img, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Unable to encode PNG for clipboard.'));
    }, 'image/png');
  });

  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
