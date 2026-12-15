/**
 * The TV remote's Menu key (useTVMenuKey.tv.ts). Phones, tablets and the web have no remote: nothing to do here;
 * their back is the page's own back button, Android's back key or Escape.
 */
export function useTVMenuKey() {}

/** TV: while `active`, Menu runs `onBack` (useTVMenuKey.tv.ts); nothing here. */
export function useTVBack(_active: boolean, _onBack: () => void) {}
