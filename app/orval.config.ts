import { defineConfig } from 'orval'

// Generates the typed API client + TanStack Query hooks from the server's OpenAPI document.
// Refresh: `npm run api` after copying the server's /openapi/v1.json to ./openapi.json.
const paged = { query: { useInfinite: true, useInfiniteQueryParam: 'after' } }

export default defineConfig({
	server: {
		input: './openapi.json',
		output: {
			target: './src/api/generated.ts',
			client: 'react-query',
			httpClient: 'fetch',
			mode: 'single',
			override: {
				mutator: { path: './src/api/fetcher.ts', name: 'apiFetch' },
				fetch: { includeHttpResponseReturnType: false },
				operations: {
					SeriesList: paged,
					BooksList: paged,
					JobsList: paged,
					LibraryIssuesList: paged,
					SmartListsBooks: paged,
				},
			},
		},
	},
})
