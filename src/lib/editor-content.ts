import type { sections } from './site';

export type Section = (typeof sections)[number]['key'];

export interface Photo {
  file: string;
  width: number;
  height: number;
}

export interface GalleryPhoto extends Photo {
  title: string;
  description: string;
  tags: string[];
}

export interface HomeContent {
  title: string;
  subtitle: string;
  tagline: string;
  desktop: string;
  mobile: string;
}

export interface AboutContent {
  title: string;
  body: string;
  images: Photo[];
}
