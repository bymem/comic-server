import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type BookDetailDto, useBooksGet, useBooksPages } from '~/api/generated'
import { EpubReader } from '~/components/reader/EpubReader'
import { ImageReader } from '~/components/reader/ImageReader'
import { Button, Text } from '~/components/ui'
import { useReaderSettings } from '~/hooks/useReaderSettings'
import { getLocalEpubPosition, getLocalPage } from '~/lib/localPositions'

/**
 * Full-screen reader (outside the tabs, no navigation). Opens at ?page=, else where the user left off
 * (asking first when another device is somewhere else, spec 4.6), else page 1 (a finished book starts over).
 * EPUBs open in the e-book reader at their saved spot (Readium locator).
 */
export default function ReaderScreen() {
	const { id, page } = useLocalSearchParams<{ id: string; page?: string }>()
	const book = useBooksGet(id, { query: { staleTime: 0 } })
	const isEpub = book.data?.kind === 'Epub'
	const pages = useBooksPages(id, { query: { enabled: !!book.data && !isEpub, staleTime: Infinity } })
	const reader = useReaderSettings(book.data?.libraryId ?? '')
	const [chosenPage, setChosenPage] = useState<number>()
	const [chosenLocator, setChosenLocator] = useState<string | null>()

	const close = () => {
		if (router.canGoBack()) {
			router.back()
		} else {
			router.replace(`/book/${id}`)
		}
	}

	const error = book.error ?? pages.error ?? reader.error
	if (error) {
		return (
			<Dark>
				<Text className="text-center text-white">{errorMessage(error)}</Text>
				<Button variant="outline" onPress={close}>
					<Text>Close</Text>
				</Button>
			</Dark>
		)
	}

	if (book.data && isEpub && reader.settings) {
		const progress = book.data.progress
		const local = getLocalEpubPosition(id)
		const asks = !!progress?.otherDeviceName && !progress.finished && !!progress.locator && !!local && local.position !== progress.page
		if (asks && chosenLocator === undefined) {
			const serverPercent = `${Math.round(progress.percentage ?? 0)}%`
			const localPercent = `${Math.round(local.percentage)}%`
			return (
				<Dark>
					<View className="items-center gap-2">
						<Text size="xl" className="text-center font-bold text-white">
							Continue from {serverPercent}?
						</Text>
						<Text className="text-center text-white/70">
							You read up to {serverPercent} on {progress.otherDeviceName}. This device was at {localPercent}.
						</Text>
					</View>
					<Button variant="brand" onPress={() => setChosenLocator(progress.locator!)}>
						<Text>Continue from {serverPercent}</Text>
					</Button>
					<Button variant="outline" onPress={() => setChosenLocator(local.locator)}>
						<Text>Stay at {localPercent}</Text>
					</Button>
				</Dark>
			)
		}

		const resume = progress && !progress.finished ? progress.locator : undefined
		return (
			<EpubReader
				key={id}
				book={book.data}
				startLocator={chosenLocator ?? resume ?? undefined}
				settings={reader.settings}
				defaults={reader.defaults}
				onSettingsChange={reader.change}
				onClose={close}
			/>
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
