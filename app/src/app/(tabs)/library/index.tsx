import { Platform } from 'react-native'

import BrowseScreen from '~/screens/BrowseScreen'
import LibrariesScreen from '~/screens/LibrariesScreen'

// TV: the top bar's Library dropdown leads to the library pages, so the first page is all libraries
export default Platform.isTV ? LibrariesScreen : BrowseScreen
