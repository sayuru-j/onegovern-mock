# Changelog

## Unreleased

### Routing
- Added a Vercel rewrite so every path, including a refresh of `/access` or `/access/users`, serves the app. Existing files such as hashed assets are still served directly.

### Mirror
- Rebuilt Mirror as a guided copy: searchable source and target pickers, a side-by-side access diff, include or exclude, Mirror / Add-only / Replace, a risk preview, justification and schedule, then a per-item run with undo and a Trail entry.
- Run history stays a compact tenant table. Templates stay saved profiles. A finished job raises a toast and a notification. Empty, loading, label-connector error and partial-failure states are covered.

### Fixes
- Density and save-view controls are icons with tooltips and names, aligned with the other toolbar buttons.
- Dark-mode captures now follow the theme toggle. Fullscreen, directories, the notification panel, toasts, the column chooser and the save-view dialog use the same dark surfaces.

### Notifications and directory tools
- Rebuilt the bell into a notification drawer: unread badge, filter tabs, day groups, severity, relative time, mark read, mark all read, deep links, and the source empty state.
- Toasts stack in one corner, with success, info, warning and danger variants, an action such as Undo or View, a dismiss control, an auto-dismiss bar, and pause on hover.
- Users, Groups and Sites can fill the viewport from the toolbar. Esc or the same control exits. The toolbar, filters, selection and pager stay.
- Carried over a column chooser, compact/comfortable density, saved views, CSV export on Groups and Sites, and a header tenant switcher.

### Directories
- Matched the original Users, Groups, and Sites directories: one-line rows, a toolbar inside the table, a filtered total, column filters, page-level selection, a manage side panel, a right-click menu, and a detail drawer that still opens the full page.
- Clickable summary chips replace the tall KPI cards and drive the same category filters. Counts, guest emails, “Not mail-enabled”, and the shared last-modified time are unchanged.
- Every other list uses the same compact row height, zebra, and rows-per-page pager.

### Craft
- Sharpened type, spacing, elevation, and focus treatment while keeping the OneGovern teal, Manrope, three-bar mark, floating dock, and section tabs.
- Rebuilt tables with sticky headers, a visible sort affordance, row hover, a keyboard-openable row, and clearer pagination.
- Gave charts a filled series, a readable tooltip, and theme-aware grid lines in light and dark.
- Replaced the empty-state glyph and the flat skeleton with an icon, a shimmer, and a clearer error panel.
- Added motion on pages, menus, dialogs, and toasts, and turned it off when `prefers-reduced-motion` is set.
- Rebuilt the command palette with grouped results, keyboard movement, and a header search field.
- Matched dark mode elevation, menus, charts, and focus rings to the light theme.
- Tightened the shell at 1280px and on tablet, including the dock, tabs, and page padding.
- Set focus rings, `aria-sort`, dialog labeling, and accent-colored controls so keyboard use is visible.
