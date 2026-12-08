import type { Metadata } from 'next'

interface PageMeta {
  title: string
  description: string
  path: string
  publishedTime?: string
}

export function pageMetadata({ title, description }: PageMeta): Metadata {
  return { title, description }
}

export function gameMetadata(gameId: string, description: string): Metadata {
  return { title: gameId, description }
}
