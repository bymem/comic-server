import AllBooksScreen from '~/screens/AllBooksScreen'

/** Home's "Recently added" → See all: every book, newest first. */
export default function RecentlyAdded() {
	return <AllBooksScreen initialSort="added" backTo="/" backLabel="Home" />
}
