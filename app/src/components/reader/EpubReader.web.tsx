import { EpubNavigator, type EpubNavigatorListeners, EpubPreferences, type IEpubPreferences } from '@readium/navigator'
import { HttpFetcher, type Link, Locator, Manifest, Publication, ReadingProgression } from '@readium/shared'
import { useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { Bookmark, BookmarkCheck, List, ListTree, Settings2, X } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { authFetch } from '~/api/fetcher'
import type { BookDetailDto, BookmarkDto, EpubSettingsDto, ReaderSettingsDto } from '~/api/generated'
import { bookmarksCreate, bookmarksDelete, getBookmarksListQueryKey, useBookmarksList } from '~/api/generated'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { MenuItem } from '~/components/MenuButton'
import { BookmarksPanel } from '~/components/reader/BookmarksPanel'
import { EpubSettingsPanel } from '~/components/reader/EpubSettingsPanel'
import { epubFonts, epubThemes } from '~/components/reader/epubStyles'
import { EndOfBook } from '~/components/reader/ImageReader'
import { PageSlider } from '~/components/reader/PageSlider'
import { ReaderSheet } from '~/components/reader/ReaderSheet'
import { lateClickMs, usePanelLock } from '~/components/reader/usePanelLock'
import { RoundButton } from '~/components/RoundButton'
import { Button, Text } from '~/components/ui'
import { useReadingProgress } from '~/hooks/useReadingProgress'

type Props = {
	book: BookDetailDto
	/** Readium locator (JSON) to open at; none = the start. */
	startLocator?: string
	settings: ReaderSettingsDto
	/** The library's defaults, for the settings' "reset to defaults". */
	defaults?: ReaderSettingsDto
	onSettingsChange: (patch: Partial<ReaderSettingsDto>) => void
	onClose: () => void
}

const lineHeights = { Original: null, Normal: 1.4, Relaxed: 1.7, Loose: 2 }
const gutters = { Small: 12, Medium: 32, Large: 64 }

/** Height of the strips holding the faint chapter line above the text and the position line below it (centred, with room around them). */
const runningTop = 48
const runningBottom = 64

/** Two columns side by side from this width (landscape iPad, desktop), like an open book. */
const twoColumnMinWidth = 900

/** Our settings → Readium's. Null clears a value, so switching back to "Book's own" works. */
function toReadium(epub: EpubSettingsDto, wideScreen: boolean): IEpubPreferences {
	return {
		columnCount: epub.scroll ? null : wideScreen ? 2 : 1,
		...epubThemes[epub.theme ?? 'White'],
		fontSize: (epub.fontSize ?? 100) / 100,
		fontFamily: epubFonts[epub.font ?? 'Original'],
		lineHeight: lineHeights[epub.lineSpacing ?? 'Original'],
		pageGutter: gutters[epub.margins ?? 'Medium'],
		// Readium leaves the gutter out while scrolling: the same margins at the sides there
		scrollPaddingLeft: epub.scroll ? gutters[epub.margins ?? 'Medium'] : null,
		scrollPaddingRight: epub.scroll ? gutters[epub.margins ?? 'Medium'] : null,
		scroll: !!epub.scroll,
	}
}

/** Keys Readium passes on while the book's own page has the focus (arrows, space, page up/down, esc). */
const keyboardPeripherals = [
	{ type: 'right', keyCombos: [{ keyCode: 39 }] },
	{ type: 'left', keyCombos: [{ keyCode: 37 }] },
	{ type: 'next', keyCombos: [{ keyCode: 32 }, { keyCode: 34 }] },
	{ type: 'previous', keyCombos: [{ keyCode: 33 }] },
	{ type: 'close', keyCombos: [{ keyCode: 27 }] },
]

type Loaded = {
	navigator: EpubNavigator
	positions: Locator[]
	toc: Link[]
	rtl: boolean
	chapterTitle: (href: string) => string | undefined
	/** A saved locator with its link moved to the file's current version (see toCurrentVersion). */
	current: (saved: Locator) => Locator
}

/**
 * The e-book reader (spec 4.4): Readium's navigator shows the EPUB, our bars and sheets sit on top — the same
 * shell as the image reader. Tap the sides to turn, the middle for the bars; keyboard: arrows, space, esc.
 */
export function EpubReader({ book, startLocator, settings, defaults, onSettingsChange, onClose }: Props) {
	const insets = useSafeAreaInsets()
	const screen = useWindowDimensions()
	const wideScreen = screen.width > screen.height && screen.width >= twoColumnMinWidth
	const queryClient = useQueryClient()
	const epub = settings.epub ?? {}
	const container = useRef<HTMLDivElement>(null)
	const [loaded, setLoaded] = useState<Loaded>()
	const [error, setError] = useState<string>()
	const [locator, setLocator] = useState<Locator>()
	const [startPosition, setStartPosition] = useState<number>()
	const [showBars, setShowBars] = useState(false)
	// When the controls came up: the late click of the tap that showed them must not hide them again
	const barsShownAt = useRef(0)
	useEffect(() => {
		if (showBars) {
			barsShownAt.current = Date.now()
		}
	}, [showBars])
	const [atEnd, setAtEnd] = useState(false)
	// Where the slider is being dragged to, for the % below it
	const [scrubPosition, setScrubPosition] = useState<number | null>(null)
	// The fades and dim are in the app's own background colour, like the comic reader's
	const backdrop = useColorScheme().colorScheme === 'dark' ? '11, 9, 10' : '255, 255, 255'
	const [sheet, setSheet] = useState<'settings' | 'bookmarks' | 'contents' | null>(null)

	const position = locator?.locations.position ?? 0
	const positionCount = loaded?.positions.length ?? 0
	// At the very end the locator still points at the start of the last screen: count that as the whole book
	const progression = loaded && !loaded.navigator.canGoForward ? 1 : (locator?.locations.totalProgression ?? 0)
	const locatorJson = locator ? JSON.stringify(locator.serialize()) : ''
	const { touch } = useReadingProgress(book.id!, position, startPosition ?? 0, locator ? { locator: locatorJson, progression } : undefined)

	const forward = () => {
		touch()
		const navigator = loaded?.navigator
		if (!navigator || atEnd) {
			return
		}
		if (!navigator.canGoForward) {
			// Past the last page: the end screen (next book / close)
			setAtEnd(true)
			setShowBars(false)
		} else {
			navigator.goForward(false, () => {})
		}
	}
	const backward = () => {
		touch()
		if (atEnd) {
			setAtEnd(false)
		} else {
			loaded?.navigator.goBackward(false, () => {})
		}
	}

	// Listeners and keys are registered once with Readium; they call the latest functions from here
	// No page turning while a panel is open (and a moment after); Esc still closes it
	const locked = usePanelLock(sheet != null)
	const unlessLocked = (action: () => void) => () => {
		if (!locked) {
			action()
		}
	}

	const actions = useRef({ next: () => {}, previous: () => {}, left: () => {}, right: () => {}, close: () => {}, touch: () => {}, tap: (_fraction: number) => {} })
	actions.current = {
		next: unlessLocked(forward),
		previous: unlessLocked(backward),
		// Arrows follow the book's direction (right to left: the left arrow goes on)
		left: unlessLocked(() => (loaded?.rtl ? forward() : backward())),
		right: unlessLocked(() => (loaded?.rtl ? backward() : forward())),
		close: () => (sheet ? setSheet(null) : onClose()),
		touch,
		tap: (fraction) => {
			if (locked) {
				return
			}
			touch()
			// Scroll mode too: the sides go on a screen, or to the next chapter at a chapter's end
			if (fraction > 0.3 && fraction < 0.7) {
				setShowBars((visible) => !visible)
			} else if (fraction >= 0.7 !== !!loaded?.rtl) {
				forward()
			} else {
				backward()
			}
		},
	}

	// Open the book once: manifest → publication → positions → navigator
	useEffect(() => {
		let cancelled = false
		let navigator: EpubNavigator | undefined
		const element = container.current!

		const open = async () => {
			const manifestUrl = new URL(`/api/v1/books/${book.id}/epub/manifest.json`, window.location.origin).href
			const response = await authFetch(manifestUrl)
			if (!response.ok) {
				const problem = await response.json().catch(() => undefined)
				throw new Error(problem?.detail ?? problem?.title ?? `The book couldn't be opened (${response.status}).`)
			}
			const manifest = Manifest.deserialize(await response.json())
			if (!manifest) {
				throw new Error("The book couldn't be opened.")
			}
			// The manifest's links are relative to it, and are loaded under the reading pass the server sent along:
			// Safari doesn't send the login cookie for files the book's pages load themselves (CSS, images)
			const access = response.headers.get('X-Epub-Access') ?? ''
			const baseUrl = new URL(`/api/v1/books/${book.id}/epub/${encodeURIComponent(access)}/manifest.json`, window.location.origin).href
			manifest.setSelfLink(baseUrl)
			const publication = new Publication({ manifest, fetcher: new HttpFetcher(authFetch, baseUrl) })
			const positions = await publication.positionsFromManifest()
			if (cancelled) {
				return
			}

			// One press can arrive as both a tap and a click: handle it once
			let lastPress = 0
			const onClick = (event: { x: number; interactiveElement?: string }) => {
				// Links in the book work as links
				if (event.interactiveElement) {
					return false
				}
				const now = Date.now()
				if (now - lastPress > 250) {
					// Readium reports device pixels
					actions.current.tap(event.x / window.devicePixelRatio / Math.max(1, element.clientWidth))
				}
				lastPress = now
				return true
			}
			const listeners: EpubNavigatorListeners = {
				frameLoaded: () => {},
				positionChanged: (next) => {
					setLocator(next)
					setStartPosition((start) => start ?? next.locations.position ?? 0)
				},
				viewportChanged: () => {},
				timelineItemChanged: () => {},
				tap: onClick,
				click: onClick,
				zoom: () => {},
				miscPointer: () => {},
				// Scrolling counts as reading (reading-time clock)
				scroll: () => actions.current.touch(),
				customEvent: () => {},
				handleLocator: (target) => {
					// Links out of the book open in a new tab; links within it are followed by Readium
					if (/^(https?:|mailto:|tel:)/i.test(target.href)) {
						window.open(target.href, '_blank', 'noopener,noreferrer')
						return true
					}
					return false
				},
				textSelected: () => {},
				contentProtection: () => {},
				contextMenu: () => {},
				peripheral: (data) => {
					const action = actions.current[data.type as 'next' | 'previous' | 'left' | 'right' | 'close']
					action?.()
				},
			}

			const version = manifest.readingOrder.items[0]?.href.split('/')[0] ?? ''
			const current = (saved: Locator) => toCurrentVersion(saved, version)
			const parsed = parseLocator(startLocator)
			const initial = parsed && current(parsed)
			navigator = new EpubNavigator(element, publication, listeners, positions, initial, {
				preferences: toReadium(epub, wideScreen),
				defaults: {},
				keyboardPeripherals,
				// The book's images, CSS and fonts come from this server; Readium's page policy blocks other sites
				injectables: { rules: [], allowedDomains: [window.location.origin] },
				// Readium would switch the book's requests to https; a home server often runs on plain http
				upgradeInsecureRequests: window.location.protocol === 'https:' ? 'always' : 'never',
			})
			await navigator.load()
			if (cancelled) {
				await navigator.destroy()
				return
			}
			setLoaded({
				navigator,
				positions,
				toc: manifest.toc?.items ?? [],
				rtl: navigator.readingProgression === ReadingProgression.rtl,
				chapterTitle: (href) => publication.readingOrder.findWithHref(href.split('#')[0])?.title,
				current,
			})
		}

		open().catch((reason: unknown) => {
			if (!cancelled) {
				setError(reason instanceof Error ? reason.message : "The book couldn't be opened.")
			}
		})
		return () => {
			cancelled = true
			navigator?.destroy().catch(() => {})
		}
		// Opened once per book; settings changes are applied below without reopening
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [book.id])

	// Settings apply at once
	const readiumSettings = JSON.stringify(toReadium(epub, wideScreen))
	useEffect(() => {
		loaded?.navigator.submitPreferences(new EpubPreferences(JSON.parse(readiumSettings))).catch(() => {})
	}, [loaded, readiumSettings])

	// Keyboard while our own page has the focus (Readium passes on the keys pressed inside the book)
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null
			if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') {
				if (event.key === 'Escape') {
					target.blur()
				}
				return
			}
			const keys: Record<string, () => void> = {
				ArrowRight: actions.current.right,
				ArrowLeft: actions.current.left,
				' ': actions.current.next,
				PageDown: actions.current.next,
				PageUp: actions.current.previous,
				Escape: actions.current.close,
			}
			const action = keys[event.key]
			if (action) {
				event.preventDefault()
				action()
			}
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [])

	// Bookmarks: the current position, with the exact locator
	const bookmarks = useBookmarksList(book.id!)
	const shownBookmark = bookmarks.data?.find((bookmark) => bookmark.page === position)
	const addBookmark = (label?: string) => bookmarksCreate(book.id!, { page: position, locator: locatorJson, label })
	const toggleBookmark = async () => {
		if (shownBookmark) {
			await bookmarksDelete(shownBookmark.id!)
		} else {
			await addBookmark()
		}
		queryClient.invalidateQueries({ queryKey: getBookmarksListQueryKey(book.id!) })
	}
	const describeBookmark = (bookmark: BookmarkDto) => {
		const saved = parseLocator(bookmark.locator)
		const percent = `${Math.round((saved?.locations.totalProgression ?? 0) * 100)}%`
		return saved?.title ? `${percent} · ${saved.title}` : percent
	}

	const go = (target: Locator | Link | undefined) => {
		if (!loaded || !target) {
			return
		}
		touch()
		setAtEnd(false)
		if (target instanceof Locator) {
			loaded.navigator.go(loaded.current(target), false, () => {})
		} else {
			loaded.navigator.goLink(target, false, () => {})
		}
	}

	const percentAt = (number: number) => `${Math.round((loaded?.positions[number - 1]?.locations.totalProgression ?? 0) * 100)}%`
	const chapter = locator && (locator.title ?? loaded?.chapterTitle(locator.href))
	const theme = epubThemes[epub.theme ?? 'White']

	return (
		<View className="flex-1" style={{ backgroundColor: theme.backgroundColor }}>
			{/* Readium sizes the book to this box (its parent) and puts its frames in the inner one */}
			{/* With a panel open the book takes no touches: iPhone Safari can pass them through to its frame */}
			<div style={{ position: 'absolute', inset: 0, top: insets.top + runningTop, bottom: insets.bottom + runningBottom, pointerEvents: sheet ? 'none' : undefined }}>
				<div ref={container} style={{ position: 'absolute', inset: 0 }} />
			</div>

			{/* While reading: the chapter above the text and the position below it, faint, in the book's own text colour */}
			{loaded && !showBars && !atEnd && (
				<>
					<View pointerEvents="none" className="absolute inset-x-0 items-center justify-center px-12" style={{ top: insets.top, height: runningTop, opacity: 0.45 }}>
						<Text size="xs" numberOfLines={1} style={{ color: theme.textColor }}>
							{chapter ?? ''}
						</Text>
					</View>
					<View pointerEvents="none" className="absolute inset-x-0 items-center justify-center" style={{ bottom: insets.bottom, height: runningBottom, opacity: 0.45 }}>
						<Text size="xs" style={{ color: theme.textColor, fontVariant: ['tabular-nums'] }}>
							{Math.max(1, position)} of {positionCount}
						</Text>
					</View>
				</>
			)}

			{!loaded && !error && (
				<View className="absolute inset-0 items-center justify-center">
					<ActivityIndicator color={theme.textColor} />
				</View>
			)}
			{error && (
				<View className="absolute inset-0 items-center justify-center gap-4 bg-background p-6">
					<Text className="text-center">{error}</Text>
					<Button variant="outline" onPress={onClose}>
						<Text>Close</Text>
					</Button>
				</View>
			)}

			{atEnd && <EndOfBook book={book} onClose={onClose} />}

			{showBars && !atEnd && loaded && (
				<>
					{/* The page dims a little while the controls are up and takes the touches: a tap hides the controls, nothing turns the page */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(${backdrop}, 0.35)` }]}>
						<Pressable className="flex-1" onPress={() => Date.now() - barsShownAt.current > lateClickMs && setShowBars(false)} aria-label="Hide controls" />
					</Animated.View>

					{/* Top: close, bookmark and options over a fade, then the title */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
						<LinearGradient colors={[`rgba(${backdrop}, 0.85)`, `rgba(${backdrop}, 0)`]} pointerEvents="box-none" style={{ paddingTop: insets.top + 8, paddingBottom: 48, paddingHorizontal: 16, gap: 12 }}>
							<View className="flex-row items-center justify-between" pointerEvents="box-none">
								<RoundButton icon={X} label="Close reader" onPress={onClose} />
								<View className="flex-row gap-2">
									<RoundButton
										icon={shownBookmark ? BookmarkCheck : Bookmark}
										label={shownBookmark ? 'Remove bookmark' : 'Bookmark this page'}
										onPress={toggleBookmark}
										checked={!!shownBookmark}
									/>
									<OptionsMenu>
										<MenuItem icon={List} label="Bookmarks" onPress={() => setSheet('bookmarks')} />
										{loaded.toc.length > 0 && <MenuItem icon={ListTree} label="Contents" onPress={() => setSheet('contents')} />}
										<MenuItem icon={Settings2} label="Reader settings" onPress={() => setSheet('settings')} />
									</OptionsMenu>
								</View>
							</View>
							<View pointerEvents="none">
								<Text className="text-2xl font-extrabold" numberOfLines={2}>
									{book.title}
								</Text>
								{book.seriesName && (
									<Text className="text-foreground-muted" numberOfLines={1}>
										{book.seriesName}
									</Text>
								)}
							</View>
						</LinearGradient>
					</Animated.View>

					{/* Bottom: the position bar, then the chapter and how far in */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} pointerEvents="box-none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
						<LinearGradient colors={[`rgba(${backdrop}, 0)`, `rgba(${backdrop}, 0.85)`]} pointerEvents="box-none" style={{ paddingTop: 32, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
							<PageSlider
								page={Math.max(1, position)}
								pageCount={positionCount}
								rtl={loaded.rtl}
								counter={false}
								onScrub={setScrubPosition}
								onChange={(number) => go(loaded.positions[number - 1])}
							/>
							<View className="flex-row justify-between gap-4" style={{ marginTop: -6 }}>
								<Text size="sm" className="flex-1 text-foreground-muted" numberOfLines={1}>
									{chapter ?? ''}
								</Text>
								<Text size="sm" className="text-foreground-muted" style={{ fontVariant: ['tabular-nums'] }}>
									{percentAt(scrubPosition ?? Math.max(1, position))}
								</Text>
							</View>
						</LinearGradient>
					</Animated.View>
				</>
			)}

			{sheet === 'settings' && (
				<ReaderSheet title="Reader settings" onClose={() => setSheet(null)}>
					<EpubSettingsPanel settings={epub} defaults={defaults?.epub} onChange={(patch) => onSettingsChange({ epub: { ...epub, ...patch } })} />
				</ReaderSheet>
			)}
			{sheet === 'bookmarks' && (
				<ReaderSheet title="Bookmarks" onClose={() => setSheet(null)}>
					<BookmarksPanel
						bookId={book.id!}
						addLabel={`Bookmark ${percentAt(position)}`}
						onAdd={addBookmark}
						describe={describeBookmark}
						onOpen={(bookmark) => {
							setSheet(null)
							go(parseLocator(bookmark.locator))
						}}
					/>
				</ReaderSheet>
			)}
			{sheet === 'contents' && loaded && (
				<ReaderSheet title="Contents" onClose={() => setSheet(null)}>
					<View>
						<ContentsList
							links={loaded.toc}
							depth={0}
							current={locator?.href}
							onOpen={(link) => {
								setSheet(null)
								go(link)
							}}
						/>
					</View>
				</ReaderSheet>
			)}
		</View>
	)
}

/** Table of contents, nested entries indented; the current chapter in bold. */
function ContentsList({ links, depth, current, onOpen }: { links: Link[]; depth: number; current?: string; onOpen: (link: Link) => void }) {
	return (
		<>
			{links.map((link, index) => {
				const isCurrent = !!current && link.href.split('#')[0] === current.split('#')[0]
				return (
					<View key={`${link.href}-${index}`}>
						<Pressable onPress={() => onOpen(link)} className="min-h-11 justify-center py-2" style={{ paddingLeft: depth * 16 }} role="button">
							<Text className={isCurrent ? 'font-semibold' : undefined}>{link.title || 'Untitled'}</Text>
						</Pressable>
						{!!link.children?.items.length && <ContentsList links={link.children.items} depth={depth + 1} current={current} onOpen={onOpen} />}
					</View>
				)
			})}
		</>
	)
}

/**
 * Links in the manifest start with the file's version ("1796503886115046/OEBPS/ch1.xhtml"), so they can be
 * cached for good. A spot saved before the file changed points at the old version: move it to the current one.
 */
function toCurrentVersion(saved: Locator, version: string): Locator {
	const href = saved.href.replace(/^\d+\//, `${version}/`)
	return href === saved.href ? saved : (Locator.deserialize({ ...saved.serialize(), href }) ?? saved)
}

function parseLocator(json: string | null | undefined): Locator | undefined {
	try {
		return json ? Locator.deserialize(JSON.parse(json)) : undefined
	} catch {
		return undefined
	}
}
