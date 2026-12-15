import { createContext } from 'react'

/**
 * Lets the login sheet's content take the back key (the TV remote's Menu, Android's back) first: its handler returns
 * true when it used it, e.g. the PIN pad removing the last digit. Otherwise back closes the sheet.
 */
export const SheetBackContext = createContext<{ current: (() => boolean) | null } | null>(null)
