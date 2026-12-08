import { serializeJsonLd, type JsonLd as JsonLdData } from '@/lib/seo/structured-data'

/** Structured data for search engines, written into the page as a script tag. */
export function JsonLd({ data }: { data: JsonLdData }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
}
