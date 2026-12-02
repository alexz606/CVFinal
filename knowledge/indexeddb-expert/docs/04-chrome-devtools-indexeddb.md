# Viewing and deleting IndexedDB data in Chrome DevTools

**Source:** "View and change IndexedDB data", https://developer.chrome.com/docs/devtools/storage/indexeddb
(read from the `GoogleChrome/developer.chrome.com` source repo, which is archived, so labels may have moved since. In
current Chrome the "Clear storage" pane is called **Storage**.)

## View
1. "Click the **Application** tab to open the Application panel. Expand the **IndexedDB** menu to see which databases
   are available." An entry like `notes - https://mdn.github.io` is the database name plus the origin that can access it.
   Below it are object stores and their indexes.
2. "Click a database to see its origin and version number." Use this to debug migrations.
3. "Click an object store to see its key-value pairs." **Total entries** is the record count. **Key generator value**
   is the next key, shown only for auto-increment stores.
4. Click a cell in the **Value** column to expand the value.
5. Click an index to sort the object store by that index.
- Known limitation: "Third-party databases are not visible" (e.g. inside iframes from other origins).

## Refresh
"IndexedDB values in the Application panel do not update in real-time. Click **Refresh** … or view a database and click
**Refresh database** to refresh all data."

## Edit
"IndexedDB keys and values are not editable from the Application panel." Run JavaScript in the Console or a **Snippet** instead.

## Delete
- One entry: select the row, then press <kbd>Delete</kbd> or click **Delete Selected**.
- All entries in a store: view the store, then **Clear object store**.
- The database: view it, then **Delete database**.
- All IndexedDB storage: open the **Clear storage** pane (now **Storage**), make sure **IndexedDB** is checked, then
  click **Clear site data**.

## Applies to this app
User-help steps in `docs/05-troubleshooting-hangs-devtools.md` use exactly these labels. Warn users that Clear object
store, Delete database and Clear site data delete their library permanently, and suggest Export first.
