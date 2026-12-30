import { isSupabaseConfigured, supabase } from './supabase';

export type MediaKind = 'image' | 'video';

export interface ProcessedMedia {
  kind: MediaKind;
  /** What we actually upload. Images are re-encoded from a canvas, so EXIF/GPS never leaves the device. */
  blob: Blob;
  /** Local preview URL (blob:). Revoke with revokeMediaPreview when discarded. */
  previewUrl: string;
  mime: string;
  bytes: number;
  originalBytes: number;
  width?: number;
  height?: number;
  /** True when the image was re-encoded and its metadata stripped. */
  strippedMetadata: boolean;
}

export const MEDIA_BUCKET = 'nova-media';
export const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;
const IMAGE_QUALITY = 0.86;

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/webp': '.webp',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

export function revokeMediaPreview(url?: string | null) {
  if (!url || !url.startsWith('blob:')) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Already revoked / not supported.
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the file. Please try again.'));
    reader.readAsDataURL(blob);
  });
}

async function decodeImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // `from-image` applies the EXIF orientation while drawing, so the photo
      // does not end up sideways after we strip the metadata.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          release: () => {
            try {
              bitmap.close();
            } catch {
              // Ignore.
            }
          },
        };
      }
      bitmap.close();
    } catch {
      // Fall through to the <img> decoder (older browsers / some formats).
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.decoding = 'async';
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('decode'));
      element.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('decode');
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('This browser does not support this image format (like HEIC). Choose JPG, PNG or WebP.');
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // WebP encoder unavailable: fall back to JPEG (also metadata-free).
        canvas.toBlob(
          (fallback) => {
            if (fallback) resolve(fallback);
            else reject(new Error('Could not process the image. Please try again.'));
          },
          'image/jpeg',
          quality,
        );
      },
      'image/webp',
      quality,
    );
  });
}

/**
 * Prepare a picked file for publishing:
 *  - images: decode (honouring orientation), resize to max 1600px, re-encode as
 *    WebP/JPEG. Re-encoding drops EXIF (camera, timestamps, GPS) completely.
 *  - videos: kept as-is (max 15MB) — browsers cannot re-encode video metadata.
 */
export async function processMediaFile(file: File): Promise<ProcessedMedia> {
  const declared = (file.type || '').toLowerCase();
  const isImage = declared.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i.test(file.name);
  const isVideo = declared.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
  if (!isImage && !isVideo) throw new Error('Choose a photo or video file only.');
  if (file.size > MAX_MEDIA_BYTES) throw new Error('File must be smaller than 15MB.');

  if (isVideo) {
    const mime = declared.startsWith('video/')
      ? declared
      : /\.webm$/i.test(file.name)
        ? 'video/webm'
        : /\.mov$/i.test(file.name)
          ? 'video/quicktime'
          : 'video/mp4';
    const blob = declared.startsWith('video/') ? file : new Blob([file], { type: mime });
    return {
      kind: 'video',
      blob,
      previewUrl: URL.createObjectURL(blob),
      mime: blob.type || mime,
      bytes: blob.size,
      originalBytes: file.size,
      strippedMetadata: false,
    };
  }

  if (declared === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    throw new Error('SVG upload is not supported. Choose JPG, PNG or WebP.');
  }

  const decoded = await decodeImage(file);
  try {
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not process the image.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    // Only pixels are copied: EXIF / XMP / GPS chunks are never part of the output.
    context.drawImage(decoded.source, 0, 0, width, height);
    const blob = await encodeCanvas(canvas, IMAGE_QUALITY);
    return {
      kind: 'image',
      blob,
      previewUrl: URL.createObjectURL(blob),
      mime: blob.type || 'image/webp',
      bytes: blob.size,
      originalBytes: file.size,
      width,
      height,
      strippedMetadata: true,
    };
  } finally {
    decoded.release();
  }
}

function friendlyUploadError(message: string): string {
  if (/bucket not found/i.test(message)) {
    return 'Media storage bucket (nova-media) is not set up yet. Run the new migration in Supabase SQL Editor.';
  }
  if (/row-level security|not authorized|permission|unauthorized/i.test(message)) {
    return 'Upload permission was not granted. Log in again and try.';
  }
  if (/payload too large|maximum allowed size|exceeded/i.test(message)) {
    return 'The file is larger than 15MB or the storage limit has been reached.';
  }
  if (/mime type|invalid.*type/i.test(message)) {
    return 'This file type cannot be uploaded. Choose JPG, PNG, WebP, MP4, WebM or MOV.';
  }
  if (/failed to fetch|network|load failed/i.test(message)) {
    return 'Upload failed — check your internet and try again.';
  }
  return 'Upload failed. Please try again.';
}

/** Uploads a processed file to the `nova-media` bucket under the user's own folder. */
export async function uploadProcessedMedia(media: ProcessedMedia, layerId: string): Promise<string> {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured — upload is not possible.');
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (userError || !userId) throw new Error('Please log in first to upload.');

  const extension =
    EXTENSION_BY_MIME[media.mime] ??
    (media.kind === 'image' ? (media.mime === 'image/png' ? '.png' : '.jpg') : '.mp4');
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${layerId}/${randomId}${extension}`;

  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, media.blob, {
    contentType: media.mime || undefined,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error(friendlyUploadError(error.message));

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Could not get the upload URL. Please try again.');
  return data.publicUrl;
}
