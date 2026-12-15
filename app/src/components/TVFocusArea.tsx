import type { ReactNode } from 'react'
import { type StyleProp, View, type ViewProps, type ViewStyle } from 'react-native'

type Props = {
	children: ReactNode
	/** Lays out the children (a row of buttons); without it the children come as they are. */
	style?: StyleProp<ViewStyle>
	pointerEvents?: ViewProps['pointerEvents']
}

/**
 * A focus area for the TV remote (TVFocusArea.tv.tsx). Phones, tablets and the web have no remote: the children
 * alone, or in a plain View when a style is given.
 */
export function TVFocusArea({ children, style, pointerEvents }: Props) {
	if (style) {
		return (
			<View style={style} pointerEvents={pointerEvents}>
				{children}
			</View>
		)
	}
	return children
}
