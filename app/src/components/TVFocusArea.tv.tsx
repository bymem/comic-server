import type { ReactNode } from 'react'
import { type StyleProp, TVFocusGuideView, type ViewProps, type ViewStyle } from 'react-native'

type Props = {
	children: ReactNode
	/** Lays out the children (a row of buttons). */
	style?: StyleProp<ViewStyle>
	pointerEvents?: ViewProps['pointerEvents']
}

/**
 * TV (TVFocusArea.tsx elsewhere): one focus area across its width (tvOS's TVFocusGuideView with autoFocus), so moving
 * up or down onto it lands on the control last focused there, else its first.
 */
export function TVFocusArea({ children, style, pointerEvents }: Props) {
	return (
		<TVFocusGuideView autoFocus style={style} pointerEvents={pointerEvents}>
			{children}
		</TVFocusGuideView>
	)
}
