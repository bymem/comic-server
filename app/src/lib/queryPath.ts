import type { Query } from '@tanstack/react-query'

/** The API path a cached query is for; paged ("infinite") queries put 'infinite' before it in their key. */
export function queryPath(query: Query): string {
	const key = query.queryKey
	return String(key[0] === 'infinite' ? key[1] : key[0])
}
