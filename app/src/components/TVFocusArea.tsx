import type { ReactNode } from 'react'
// TVFocusGuideView only exists in the TV edition of React Native (undefined on the web): only rendered on TV
import { Platform, type StyleProp, TVFocusGuideView, View, type ViewProps, type ViewStyle } from 'react-native'

type Props = {
	children: ReactNode
	/** Lays out the children (a row of buttons); without it phones and the web get the children as they are. */
	style?: StyleProp<ViewStyle>
	pointerEvents?: ViewProps['pointerEvents']
}

/**
 * TV: one focus area across its width (tvOS's TVFocusGuideView with autoFocus), so moving up or down onto it lands
 * on the control last focused there, else its first. Phones, tablets and the web get no focus area: the children
 * alone, or in a plain View when a style is given.
 */
export function TVFocusArea({ children, style, pointerEvents }: Props) {
	if (Platform.isTV) {
		return (
			<TVFocusGuideView autoFocus style={style} pointerEvents={pointerEvents}>
				{children}
			</TVFocusGuideView>
		)
	}
	if (style) {
		return (
			<View style={style} pointerEvents={pointerEvents}>
				{children}
			</View>
		)
	}
	return children
}
