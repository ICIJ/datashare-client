import escape from 'lodash/escape'

export function normalizeQuote(text) {
  const trimmed = text.trim()
  return trimmed.replace(/\s+/g, ' ')
}

export function quoteSearchQuery(quote) {
  const escapedBackslashes = quote.replace(/\\/g, '\\\\')
  const escapedQuotes = escapedBackslashes.replace(/"/g, '\\"')
  return `"${escapedQuotes}"`
}

export function lockedFiltersQuery(entries) {
  const query = {}
  for (const { name, value } of entries) {
    const key = `f[${name}]`
    query[key] = query[key] ?? []
    query[key].push(value)
  }
  return query
}

export function quoteHtml(quote, url) {
  const escapedQuote = escape(quote)
  const escapedUrl = escape(url)
  return `"${escapedQuote}" <a href="${escapedUrl}">${escapedUrl}</a>`
}

export function quotePlain(quote, url) {
  return `"${quote}" ${url}`
}
