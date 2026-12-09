/** Page colours per theme: background, text, links. Shared by the e-book reader and its settings samples. */
export const epubThemes = {
	White: { backgroundColor: '#ffffff', textColor: '#1b1b1b', linkColor: '#1d4ed8' },
	Sepia: { backgroundColor: '#f4ecd8', textColor: '#5b4636', linkColor: '#8a4b16' },
	Dark: { backgroundColor: '#1e1f22', textColor: '#dcdcdc', linkColor: '#8ab4f8' },
	Black: { backgroundColor: '#000000', textColor: '#c8c8c8', linkColor: '#8ab4f8' },
} as const

/** Font stacks per font setting; null keeps the book's own. */
export const epubFonts = { Original: null, Serif: "Georgia, 'Times New Roman', serif", SansSerif: "system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif" }
