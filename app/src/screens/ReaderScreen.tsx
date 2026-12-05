import { router, useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { useBooksGet, useBooksPages } from '~/api/generated'
import { ImageReader } from '~/components/reader/ImageReader'
import { Button, Text } from '~/components/ui'

/**
 * Full-screen reader (outside the tabs, no navigation). Opens at ?page=, else where the user left off,
 * else page 1 (a finished book starts over).
 */
export default function ReaderScreen() {
	const { id, page } = useLocalSearchParams<{ id: string; page?: string }>()
	const book = useBooksGet(id)
	const isEpub = book.data?.kind === 'Epub'
	const pages = useBooksPages(id, { query: { enabled: !!book.data && !isEpub, staleTime: Infinity } })

	const close = () => {
		if (router.canGoBack()) {
			router.back()
		} else {
			router.replace(`/book/${id}`)
		}
	}

	const error = book.error ?? pages.error
	if (error || isEpub) {
		return (
			<View className="flex-1 items-center justify-center gap-4 bg-black p-6">
				<Text className="text-center text-white">{isEpub ? 'The e-book reader is coming soon.' : errorMessage(error)}</Text>
				<Button variant="outline" onPress={close}>
					<Text>Close</Text>
				</Button>
			</View>
		)
	}

	if (!book.data || !pages.data) {
		return (
			<View className="flex-1 items-center justify-center bg-black">
				<ActivityIndicator color="white" />
			</View>
		)
	}

	const progress = book.data.progress
	const resumePage = progress && !progress.finished ? progress.page : 1
	const startPage = Math.min(pages.data.length, Math.max(1, Number(page) || resumePage || 1))

	return <ImageReader key={id} book={book.data} pages={pages.data} startPage={startPage} onClose={close} />
}
