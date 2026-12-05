import type { Section } from './editor-content';
import { studioRequest } from './studio-session';

type RecordFields = { section: Section; category: string; summary: string; body: string; tags: string[]; images: File[]; author: string; location: string; rating?: number };
type GalleryFields = { description: string; tags: string[]; images: File[] };
type Draft = { title: string } & (
  | ({ kind: 'article'; id: string } & RecordFields)
  | ({ kind: 'edit-article'; id: string; expected: string } & RecordFields)
  | ({ kind: 'gallery'; id: string } & GalleryFields)
  | ({ kind: 'edit-gallery'; file: string; expected: string } & GalleryFields)
  | { kind: 'home'; id: string; subtitle: string; tagline: string; desktop?: File; mobile?: File }
  | { kind: 'about'; id: string; body: string; images: File[] }
);

export interface EditableSource {
  title: string;
  expected: string;
  body?: string;
  category?: string;
  summary?: string;
  tags?: string[];
  author?: string;
  location?: string;
  rating?: number;
  description?: string;
}

interface EncodedPhoto { content: string; width: number; height: number }
interface Published { commit: string; url: string }

async function webp(file: File): Promise<EncodedPhoto> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('请上传 15 MB 以内的 JPG、PNG 或 WebP 图片。');
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('无法读取图片，请重新选择。'); });
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器无法处理图片。');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.78, 0.65]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob?.type !== 'image/webp') throw new Error('当前浏览器无法生成 WebP 图片。');
      if (blob.size > 1_125_000) continue;
      return await new Promise<EncodedPhoto>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ content: String(reader.result).split(',')[1], width: canvas.width, height: canvas.height });
        reader.onerror = () => reject(new Error('读取图片失败，请重试。'));
        reader.readAsDataURL(blob);
      });
    }
    throw new Error('图片转换后仍过大，请缩小图片再上传。');
  } finally {
    bitmap.close();
  }
}

export async function publish(draft: Draft): Promise<Published> {
  if (draft.kind === 'home') {
    return studioRequest('/api/change', {
      ...draft, desktop: draft.desktop && await webp(draft.desktop), mobile: draft.mobile && await webp(draft.mobile),
    });
  }
  const images = [];
  for (const image of draft.images) images.push(await webp(image));
  return studioRequest(draft.kind === 'about' ? '/api/change' : '/api/public-change', { ...draft, images });
}
