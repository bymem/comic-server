type FocusHandlers<E> = {
	onFocus?: ((event: E) => void) | null
	onBlur?: ((event: E) => void) | null
}

/** TV: whether the remote is on a control, and its look (tvFocus.tv.ts). Phones, tablets and the web: nothing changes. */
export function useTVFocus<E>(_: FocusHandlers<E>): { focused: boolean; focusProps: { onFocus?: (event: E) => void; onBlur?: (event: E) => void }; focusStyle: undefined } {
	return { focused: false, focusProps: {}, focusStyle: undefined }
}
