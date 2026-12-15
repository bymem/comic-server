import { type ReactNode, useEffect, useRef } from 'react'
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { Frosted } from '~/components/Frosted'
import { SheetBackContext } from '~/components/sheetBack'
import { Text } from '~/components/ui'
import { useTVBack } from '~/lib/useTVMenuKey'

/**
 * TV (LoginSheet.tsx elsewhere): the login page's sheet (PIN, password) as a frosted card in the middle of the
 * screen over the dimmed page. Menu goes to the content first (the PIN pad removes a digit), else closes it.
 * A native pop-up closes itself on Menu before asking, so this is a layer on the page instead; the page leaves its
 * own controls out meanwhile. React Native's Animated views don't take classes, so they get plain styles.
 */
export function LoginSheet({ heading, onClose, children }: { heading: string; onClose: () => void; children: ReactNode }) {
	const back = useRef<(() => boolean) | null>(null)
	const { height } = useWindowDimensions()
	const slide = useRef(new Animated.Value(height)).current
	const fade = useRef(new Animated.Value(0)).current

	useEffect(() => {
		Animated.parallel([
			Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: true }),
			Animated.timing(fade, { toValue: 1, duration: 240, useNativeDriver: true }),
		]).start()
	}, [slide, fade])

	const close = () =>
		Animated.parallel([
			Animated.timing(slide, { toValue: height, duration: 200, useNativeDriver: true }),
			Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }),
		]).start(() => onCloseRef.current())
	const onCloseRef = useRef(onClose)
	onCloseRef.current = onClose
	const closeRef = useRef(close)
	closeRef.current = close
	useTVBack(true, () => {
		if (!back.current?.()) {
			closeRef.current()
		}
	})

	return (
		<View style={[StyleSheet.absoluteFill, { zIndex: 10 }]}>
			<Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
				{/* Not focusable: the remote moves only between the sheet's own controls */}
				<Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.4)' }]} onPress={close} aria-label="Close" focusable={false} />
			</Animated.View>
			<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }} pointerEvents="box-none">
				<Animated.View style={{ width: '100%', maxWidth: 440, transform: [{ translateY: slide }] }}>
					<Frosted glass className="rounded-[32px] border border-edge" style={{ paddingBottom: 16 }}>
						<View role="dialog" aria-label={heading}>
							{/* No Close to land on: Menu closes it */}
							<View className="px-5 pt-2">
								<View className="flex-row items-center justify-between gap-4 pt-2">
									<Text className="shrink text-lg font-bold" numberOfLines={1}>
										{heading}
									</Text>
								</View>
							</View>
							<View className="px-5 pb-2">
								<SheetBackContext.Provider value={back}>{children}</SheetBackContext.Provider>
							</View>
						</View>
					</Frosted>
				</Animated.View>
			</View>
		</View>
	)
}
