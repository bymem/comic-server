import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type BookDetailDto, useBooksGet, useBooksPages } from '~/api/generated'
import { ImageReader } from '~/components/reader/ImageReader'
import { Button, Text } from '~/components/ui'
import { useReaderSettings } from '~/hooks/useReaderSettings'
import { getLocalPage } from '~/lib/localPositions'

/**
 * Full-screen reader (outside the tabs, no navigation). Opens at ?page=, else where the user left off
 * (asking first when another device is somewhere else, spec 4.6), else page 1 (a finished book starts over).
 */
export default function ReaderScreen() {
	const { id, page } = useLocalSearchParams<{ id: string; page?: string }>()
	const book = useBooksGet(id, { query: { staleTime: 0 } })
	const isEpub = book.data?.kind === 'Epub'
	const pages = useBooksPages(id, { query: { enabled: !!book.data && !isEpub, staleTime: Infinity } })
	const reader = useReaderSettings(book.data?.libraryId ?? '')
	const [chosenPage, setChosenPage] = useState<number>()

	const close = () => {
		if (router.canGoBack()) {
			router.back()
		} else {
			router.replace(`/book/${id}`)
		}
	}

	const error = book.error ?? pages.error ?? reader.error
	if (error || isEpub) {
		return (
			<Dark>
				<Text className="text-center text-white">{isEpub ? 'The e-book reader is coming soon.' : errorMessage(error)}</Text>
				<Button variant="outline" onPress={close}>
					<Text>Close</Text>
				</Button>
			</Dark>
		)
	}

	if (!book.data || !pages.data || !reader.settings) {
		return (
			<Dark>
				<ActivityIndicator color="white" />
			</Dark>
		)
	}

	const question = page ? undefined : otherDeviceQuestion(book.data, getLocalPage(id))
	if (question && chosenPage === undefined) {
		return (
			<Dark>
				<View className="items-center gap-2">
					<Text size="xl" className="text-center font-bold text-white">
						Continue from page {question.serverPage}?
					</Text>
					<Text className="text-center text-white/70">
						You read up to page {question.serverPage} on {question.deviceName}. This device was on page {question.localPage}.
					</Text>
				</View>
				<Button variant="brand" onPress={() => setChosenPage(question.serverPage)}>
					<Text>Continue from page {question.serverPage}</Text>
				</Button>
				<Button variant="outline" onPress={() => setChosenPage(question.localPage)}>
					<Text>Stay on page {question.localPage}</Text>
				</Button>
			</Dark>
		)
	}

	const progress = book.data.progress
	const resumePage = progress && !progress.finished ? progress.page : 1
	const startPage = Math.min(pages.data.length, Math.max(1, chosenPage ?? (Number(page) || resumePage || 1)))

	return (
		<ImageReader
			key={id}
			book={book.data}
			pages={pages.data}
			startPage={startPage}
			settings={reader.settings}
			onSettingsChange={reader.change}
			onClose={close}
		/>
	)
}

/**
 * Ask only when the saved position came from another device and this device remembers a different page;
 * a device that never opened the book simply continues where the other one left off.
 */
function otherDeviceQuestion(book: BookDetailDto, localPage: number | undefined) {
	const progress = book.progress
	if (!progress || progress.finished || !progress.otherDeviceName || !localPage || localPage === progress.page) {
		return undefined
	}
	return { serverPage: progress.page!, localPage, deviceName: progress.otherDeviceName }
}

function Dark({ children }: { children: React.ReactNode }) {
	return <View className="flex-1 items-center justify-center gap-4 bg-black p-6">{children}</View>
}
