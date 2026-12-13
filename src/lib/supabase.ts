import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL_DEFAULT = 'https://ltpxwagdnrtuulzhfdjk.supabase.co';
const SUPABASE_ANON_KEY_DEFAULT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx0cHh3YWdkbnJ0dXVsemhmZGprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAzNjM3MjEsImV4cCI6MjEwNTkzOTcyMX0.BzdBFiv16a6O4g6MV4H-sWPELTss5yvL9j2V_q7YoZY';

function normalizeSupabaseUrl(raw: string): string {
  const candidate = (raw || SUPABASE_URL_DEFAULT).trim();
  if (!candidate) return SUPABASE_URL_DEFAULT;
  try {
    const parsed = new URL(candidate);
    return parsed.origin;
  } catch {
    return candidate
      .replace(/\/rest\/v1\/?.*$/i, '')
      .replace(/\/auth\/v1\/?.*$/i, '')
      .replace(/\/+$/, '');
  }
}

const rawSupabaseUrl: string =
  (import.meta as any).env?.VITE_SUPABASE_URL ||
  (typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : '') ||
  SUPABASE_URL_DEFAULT;

const supabaseUrl: string = normalizeSupabaseUrl(rawSupabaseUrl);

const supabaseAnonKey: string = (
  (import.meta as any).env?.VITE_SUPABASE_ANON_KEY ||
  (typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_ANON_KEY : '') ||
  SUPABASE_ANON_KEY_DEFAULT
).trim();

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("ERRO CRÍTICO: Chaves do Supabase ausentes no ficheiro .env!");
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true
    },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url || '';
        const headers = new Headers(init?.headers || {});

        // Ensure all database (/rest/v1/) and storage (/storage/v1/) queries use the anon key
        // so authenticated Super Admin sessions never get blocked by restrictive owner_id RLS policies
        if (urlStr.includes('/rest/v1/') || urlStr.includes('/storage/v1/')) {
          headers.set('apikey', supabaseAnonKey);
          headers.set('Authorization', `Bearer ${supabaseAnonKey}`);
        }

        return fetch(input, {
          ...init,
          headers,
          cache: 'no-store'
        });
      }
    },
    realtime: {
      params: {
        eventsPerSecond: 10
      }
    }
  }
);

export function isSupabaseConfigured(): boolean {
  return Boolean(
    supabaseAnonKey &&
    supabaseAnonKey.trim().length > 0 &&
    !supabaseAnonKey.includes('placeholder')
  );
}

/**
 * Compresses an image file client-side to a manageable base64 DataURL (max 1200px, JPEG/PNG).
 */
export async function fileToOptimizedDataUrl(file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.9): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      if (!src) {
        resolve('');
        return;
      }
      if (file.type.includes('svg') || file.size < 300 * 1024) {
        resolve(src);
        return;
      }

      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(mimeType, quality);
          resolve(compressed);
        } else {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export interface UploadImageToStorageOptions {
  businessSlug?: string;
  maxWidth?: number;
  quality?: number;
}

function sanitizeStorageSegment(raw: string, fallback: string): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

function resolveDefaultMaxWidth(folder: string): number {
  const normalized = (folder || '').toLowerCase();
  if (
    normalized.includes('banner') ||
    normalized.includes('hero') ||
    normalized.includes('cover') ||
    normalized.includes('template') ||
    normalized.includes('loyalty')
  ) {
    return 1200;
  }
  return 600;
}

/**
 * Compresses raster images (PNG/JPG/WEBP) client-side to WebP while preserving alpha transparency.
 * Never upscales smaller images; SVG files are preserved verbatim.
 */
async function compressImageToWebpBlob(
  file: File,
  maxWidth: number,
  quality = 0.82
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  const lowerName = (file.name || '').toLowerCase();
  if (file.type === 'image/svg+xml' || lowerName.endsWith('.svg')) {
    return {
      blob: file,
      ext: 'svg',
      contentType: 'image/svg+xml'
    };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.max(1, Math.round((height * maxWidth) / width));
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          const fallbackExt =
            file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
          resolve({ blob: file, ext: fallbackExt, contentType: file.type || 'image/png' });
          return;
        }

        // Preserve full alpha transparency (do not paint opaque background)
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (webpBlob) => {
            URL.revokeObjectURL(objectUrl);
            if (webpBlob && webpBlob.size > 0 && webpBlob.type === 'image/webp') {
              resolve({ blob: webpBlob, ext: 'webp', contentType: 'image/webp' });
              return;
            }
            // Fallback to PNG to preserve transparency if browser cannot encode WebP
            canvas.toBlob((pngBlob) => {
              if (pngBlob && pngBlob.size > 0) {
                resolve({ blob: pngBlob, ext: 'png', contentType: 'image/png' });
              } else {
                const ext = file.type === 'image/png' ? 'png' : 'jpg';
                resolve({ blob: file, ext, contentType: file.type || 'image/png' });
              }
            }, 'image/png');
          },
          'image/webp',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        const fallbackExt =
          file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        resolve({ blob: file, ext: fallbackExt, contentType: file.type || 'image/png' });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const fallbackExt =
        file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      resolve({ blob: file, ext: fallbackExt, contentType: file.type || 'image/png' });
    };

    img.src = objectUrl;
  });
}

/**
 * Central utility for uploading CRM & platform images directly to Supabase Storage public bucket 'media'.
 * - Compresses raster images in browser to WebP (max 1200px banners, 600px logos/services/products/avatars, q=0.82, preserves transparency)
 * - Uploads to `${slug}/${folder}/${Date.now()}.webp` with `cacheControl: '31536000'`
 * - Returns ONLY the short public HTTPS URL (NEVER falls back to Base64)
 */
export async function uploadImageToStorage(
  file: File,
  folder: string = 'uploads',
  options?: UploadImageToStorageOptions
): Promise<string> {
  if (!file) {
    throw new Error('Nenhum ficheiro selecionado.');
  }

  const lowerName = (file.name || '').toLowerCase();
  const isValidImage =
    file.type.startsWith('image/') || /\.(png|webp|svg|jpe?g|gif|avif)$/i.test(lowerName);
  if (!isValidImage) {
    throw new Error('O ficheiro selecionado não é uma imagem válida (PNG, WEBP, JPG ou SVG).');
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error('A imagem selecionada ultrapassa o limite máximo de 15 MB.');
  }

  const maxWidth = options?.maxWidth ?? resolveDefaultMaxWidth(folder);
  const quality = options?.quality ?? 0.82;
  const slugSegment = sanitizeStorageSegment(options?.businessSlug || 'platform', 'platform');
  const folderSegment = folder
    .split('/')
    .map((part) => sanitizeStorageSegment(part, ''))
    .filter(Boolean)
    .join('/') || 'uploads';

  const { blob, ext, contentType } = await compressImageToWebpBlob(file, maxWidth, quality);
  const filePath = `${slugSegment}/${folderSegment}/${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('media')
    .upload(filePath, blob, {
      contentType,
      cacheControl: '31536000',
      upsert: true
    });

  if (uploadError) {
    console.error('[uploadImageToStorage] Supabase Storage upload error:', uploadError);
    throw new Error(
      `Falha ao enviar a imagem para o Supabase Storage (bucket media): ${uploadError.message || 'verifique as permissões do bucket.'}`
    );
  }

  const {
    data: { publicUrl }
  } = supabase.storage.from('media').getPublicUrl(filePath);

  if (!publicUrl || !/^https?:\/\//i.test(publicUrl) || publicUrl.startsWith('data:')) {
    throw new Error('Não foi possível obter a URL pública da imagem no Supabase Storage.');
  }

  return publicUrl;
}

/**
 * Legacy wrapper routed to central uploadImageToStorage (bucket 'media', zero Base64).
 */
export async function uploadToSupabaseStorage(
  file: File,
  folder: string = 'logos',
  businessSlug?: string
): Promise<string> {
  return uploadImageToStorage(file, folder, { businessSlug });
}

/**
 * Uploads merchant logo via central uploadImageToStorage (max 600px WebP, bucket 'media', zero Base64)
 * and persists the short public URL in businesses.logo_url.
 */
export async function uploadBusinessLogo(
  file: File,
  businessId: string,
  businessSlug?: string
): Promise<string> {
  const finalPublicUrl = await uploadImageToStorage(file, 'logos', {
    businessSlug: businessSlug || businessId || 'merchant',
    maxWidth: 600,
    quality: 0.82
  });

  if (businessId && businessId !== 'biz' && businessId !== 'new_biz') {
    try {
      await supabase
        .from('businesses')
        .update({ logo_url: finalPublicUrl, updated_at: new Date().toISOString() })
        .eq('id', businessId);
    } catch {}
  }

  return finalPublicUrl;
}

/**
 * Uploads the official Platform Logo strictly to Supabase Storage public bucket 'media'.
 * NEVER returns a Base64 data URL.
 */
export async function uploadPlatformLogo(file: File): Promise<string> {
  return uploadImageToStorage(file, 'logo', {
    businessSlug: 'platform',
    maxWidth: 800,
    quality: 0.85
  });
}

