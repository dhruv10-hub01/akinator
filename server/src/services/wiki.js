export async function fetchWikipediaSummary(title) {
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      title,
    )}`
    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3500)
    const res = await fetch(url, {
      headers: { 'User-Agent': 'akinator-ai-demo/1.0' },
      signal: controller.signal,
    }).finally(() => clearTimeout(t))
    if (!res.ok) return null
    const data = await res.json()
    return {
      thumbnail: data?.thumbnail?.source ?? null,
      extract: data?.extract ?? null,
      pageUrl: data?.content_urls?.desktop?.page ?? null,
    }
  } catch {
    return null
  }
}

export async function fetchWikipediaThumbnail(title) {
  const s = await fetchWikipediaSummary(title)
  return s?.thumbnail ?? null
}

