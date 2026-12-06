import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { AppState, Platform } from 'react-native'

import { booksSaveProgress } from '~/api/generated'
import { setLocalEpubPosition, setLocalPage } from '~/lib/localPositions'
import { queryPath } from '~/lib/queryPath'

/** An e-book's exact spot: the Readium locator as JSON, and how far through the book (0–1). */
export type EpubProgress = { locator: string; progression: number }

/** Reading time only counts while the reader is visible and was used within this time (spec 4.6). */
const idleAfterMs = 5 * 60 * 1000
const saveDelayMs = 2000

/**
 * Saves the reader's page: 2 s after a page turn, when the reader is hidden, and when it closes.
 * Nothing is saved until the first page turn, so just opening a book doesn't change its progress.
 * Returns `touch()` — call it on any interaction to keep the reading-time clock running.
 * E-books pass `epub`: the Readium position is the page, and the locator + progression go along.
 */
export function useReadingProgress(bookId: string, page: number, startPage: number, epub?: EpubProgress) {
	const queryClient = useQueryClient()
	const lastInteraction = useRef(Date.now())
	const activeSeconds = useRef(0)
	const moved = useRef(false)
	const savedPage = useRef(startPage)
	const pageRef = useRef(page)
	pageRef.current = page
	const epubRef = useRef(epub)
	epubRef.current = epub

	/** Sends the page (and reading time) if anything changed; resolves once the server has it. */
	const save = useCallback((): Promise<unknown> => {
		if (!moved.current || (pageRef.current === savedPage.current && activeSeconds.current === 0)) {
			return Promise.resolve()
		}
		const elapsedSeconds = activeSeconds.current
		activeSeconds.current = 0
		savedPage.current = pageRef.current
		// keepalive: the save still goes through when the tab is closed or reloaded mid-book
		return booksSaveProgress(bookId, { page: pageRef.current, elapsedSeconds, ...epubRef.current }, { keepalive: true }).catch(() => {
			// Not lost for long: the next page turn saves again (offline queueing comes with Part 7)
			activeSeconds.current += elapsedSeconds
		})
	}, [bookId])

	const touch = useCallback(() => {
		lastInteraction.current = Date.now()
	}, [])

	// Reading-time clock: one tick per second while visible and recently used
	useEffect(() => {
		const timer = setInterval(() => {
			const visible = Platform.OS === 'web' ? document.visibilityState === 'visible' : AppState.currentState === 'active'
			if (visible && Date.now() - lastInteraction.current < idleAfterMs) {
				activeSeconds.current++
			}
		}, 1000)
		return () => clearInterval(timer)
	}, [])

	// Debounced save after page turns; this device's own position is remembered at once
	useEffect(() => {
		if (page !== startPage) {
			moved.current = true
			if (epubRef.current) {
				setLocalEpubPosition(bookId, { position: page, percentage: epubRef.current.progression * 100, locator: epubRef.current.locator })
			} else {
				setLocalPage(bookId, page)
			}
		}
		touch()
		const timer = setTimeout(save, saveDelayMs)
		return () => clearTimeout(timer)
	}, [bookId, page, startPage, save, touch])

	// Save when the tab/app goes to the background, and when the reader closes
	useEffect(() => {
		const onHide = () => save()
		const subscription =
			Platform.OS === 'web'
				? (document.addEventListener('visibilitychange', onHide), { remove: () => document.removeEventListener('visibilitychange', onHide) })
				: AppState.addEventListener('change', (state) => state !== 'active' && onHide())
		return () => {
			subscription.remove()
			// Book pages, lists (paged ones too), "Continue reading" and a series' Continue button show the new
			// progress: refetched once the last save has landed, or they'd fetch the old page
			save().finally(() =>
				queryClient.invalidateQueries({
					predicate: (query) => /^\/api\/v1\/(books|search|smart-lists|reading-lists|collections|series\/[0-9a-f-]{36}$)/.test(queryPath(query)),
				}),
			)
		}
	}, [save, queryClient])

	return { touch }
}
