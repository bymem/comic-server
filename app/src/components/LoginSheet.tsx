import { createContext, type ReactNode, useEffect, useRef } from 'react'
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Frosted } from '~/components/Frosted'
import { TextLink } from '~/components/TextLink'
import { Text } from '~/components/ui'
import { useWebKeyboard } from '~/hooks/useLoginPage'
import { useTVBack } from '~/lib/useTVMenuKey'

/** How far a swipe down on the handle closes the sheet. */
const swipeClose = 80
// Web has no native animation driver
const native = Platform.OS !== 'web'

/**
 * The login page's bottom sheet (PIN, password): slides up over a dimmed page, frosted, with a drag
 * handle; swipe down on the top, "Close", Escape or a tap outside closes it. Wider screens: a centred dialog.
 * React Native's Animated views don't take classes, so they get plain styles and the classes sit inside.
 */
/**
 * Lets the sheet's content take the back key (the TV remote's Menu, Android's back) first: its handler returns
 * true when it used it, e.g. the PIN pad removing the last digit. Otherwise back closes the sheet.
 */
export const SheetBackContext = createContext<{ current: (() => boolean) | null } | null>(null)

export function LoginSheet({ heading, onClose, children }: { heading: string; onClose: () => void; children: ReactNode }) {
	const back = useRef<(() => boolean) | null>(null)
	const { height, width } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const wide = width >= 640
	const slide = useRef(new Animated.Value(height)).current
	const fade = useRef(new Animated.Value(0)).current

	useEffect(() => {
		Animated.parallel([
			Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: native }),
			Animated.timing(fade, { toValue: 1, duration: 240, useNativeDriver: native }),
		]).start()
	}, [slide, fade])

	const close = () =>
		Animated.parallel([
			Animated.timing(slide, { toValue: height, duration: 200, useNativeDriver: native }),
			Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: native }),
		]).start(() => onCloseRef.current())
	const onCloseRef = useRef(onClose)
	onCloseRef.current = onClose
	const closeRef = useRef(close)
	closeRef.current = close
	// Back (the TV remote's Menu, Android's back): the content first (the PIN pad removes a digit), else it closes
	const onBack = () => {
		if (!back.current?.()) {
			closeRef.current()
		}
	}
	// TV: a native pop-up closes itself on Menu before asking, so the sheet is a layer on the page instead (below)
	// and takes Menu here
	useTVBack(true, onBack)

	// Safari on the iPhone doesn't move the page for the keyboard: the sheet lifts above it
	const keyboard = useWebKeyboard()

	// Escape closes it on the web
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onKey = (event: KeyboardEvent) => event.key === 'Escape' && closeRef.current()
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [])

	// Swipe down on the handle and heading: the sheet follows, and goes past the threshold
	const pan = useRef(
		PanResponder.create({
			onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
			onPanResponderMove: (_, gesture) => slide.setValue(Math.max(0, gesture.dy)),
			onPanResponderRelease: (_, gesture) => {
				if (gesture.dy > swipeClose || gesture.vy > 1) {
					closeRef.current()
				} else {
					Animated.timing(slide, { toValue: 0, duration: 150, useNativeDriver: native }).start()
				}
			},
		}),
	).current

	return (
		<Layer onBack={onBack}>
			<Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
				{/* TV: not focusable, the remote moves only between the sheet's own controls (Menu closes it) */}
				<Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.4)' }]} onPress={close} aria-label="Close" focusable={!Platform.isTV} />
			</Animated.View>
			<KeyboardAvoidingView
				behavior={Platform.OS === 'ios' ? 'padding' : undefined}
				// Floats free of the edges with the pages' padding around it, aligned to the bottom (above the home bar); wider screens: centred
				style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', padding: wide ? 32 : 20, paddingBottom: keyboard > 0 ? keyboard + 12 : wide ? 32 : Math.max(insets.bottom, 20) }}
				pointerEvents="box-none"
			>
				<Animated.View style={{ width: '100%', maxWidth: wide ? 440 : undefined, transform: [{ translateY: slide }] }}>
					<Frosted
						glass
						className="rounded-[32px] border border-edge"
						style={{ paddingBottom: 16 }}
					>
						<View role="dialog" aria-label={heading}>
							<View {...pan.panHandlers} className="px-5 pt-2">
								{!wide && <View className="mx-auto h-1 w-10 rounded-full bg-foreground-muted" />}
								<View className="flex-row items-center justify-between gap-4 pt-2">
									<Text className="shrink text-lg font-bold" numberOfLines={1}>
										{heading}
									</Text>
									{/* TV: the remote's Menu closes it (the pop-up handles that itself), so no Close to land on */}
									{!Platform.isTV && <TextLink label="Close" size="default" onPress={close} className="min-h-11 justify-center px-2" />}
								</View>
							</View>
							<View className="px-5 pb-2">
								<SheetBackContext.Provider value={back}>{children}</SheetBackContext.Provider>
							</View>
						</View>
					</Frosted>
				</Animated.View>
			</KeyboardAvoidingView>
		</Layer>
	)
}

/** The sheet's own layer: a pop-up, or on TV a layer over the page (see above); the page hides its own controls meanwhile. */
function Layer({ onBack, children }: { onBack: () => void; children: ReactNode }) {
	if (Platform.isTV) {
		return <View style={[StyleSheet.absoluteFill, { zIndex: 10 }]}>{children}</View>
	}
	return (
		<Modal transparent visible onRequestClose={onBack}>
			{children}
		</Modal>
	)
}
