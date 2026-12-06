// The kept files stay kept.
//
// A browser throws away a site's kept files (the service worker and its cache — all that opens the game without
// internet) when the device runs short of room, unless the site has asked to keep them for good. On 06.12 the
// installed programs did not open without a network on the owner's phone: their files were gone. So the installed
// game asks. Only the installed one: there Chrome grants it without a question (being installed is what it looks
// at), while in a browser's tab some browsers would put a question to the visitor — and nothing is asked there.
// A person who clears the browser's data clears these files too: nothing can keep them from that.

/** Asks the browser to keep this site's files when the device runs short of room; quiet if it will not. */
export function keepFiles(): void {
  const storage = navigator.storage as StorageManager | undefined;
  if (!storage?.persist || !storage.persisted) return;
  storage
    .persisted()
    .then((kept) => (kept ? true : storage.persist()))
    .catch(() => undefined);
}
