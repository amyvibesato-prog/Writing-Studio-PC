import type { TranslationDictionary } from './uk';

export const en: TranslationDictionary = {
  // App Shell & Common
  'app.loadingStorage': 'Loading local workspace…',
  'app.title': 'Writing Studio PC',
  'app.subtitle': 'Offline Writer’s Workshop',

  // Sidebar & Navigation
  'nav.ariaPrimary': 'Primary navigation',
  'nav.ariaCollapsed': 'Navigation',
  'nav.expandSidebar': 'Expand sidebar',
  'nav.collapseSidebar': 'Collapse sidebar',
  'nav.globalSearch': 'Global Search…',
  'nav.globalSearchShort': 'Search',
  'nav.globalSearchTitle': 'Global Book Search ({{hotkey}})',
  'nav.globalSearchAria': 'Global Book Search',
  'nav.dashboard': 'Overview',
  'nav.dashboardShort': 'Overview',
  'nav.manuscript': 'Manuscript',
  'nav.manuscriptShort': 'Manuscript',
  'nav.world': 'World',
  'nav.worldShort': 'World',
  'nav.relations': 'Relations',
  'nav.relationsShort': 'Relations',
  'nav.analysis': 'AI Analysis',
  'nav.analysisShort': 'Analysis',
  'nav.settings': 'Settings',
  'nav.settingsShort': 'Settings',
  'nav.noProject': 'No Project',
  'nav.supportAuthor': 'Support Author',
  'nav.supportShort': 'Support',
  'nav.supportTooltip': 'Support the project (Monobank Jar)',
  'nav.storageTooltip': 'Local storage settings',
  'storage.browserStorage': 'Browser Storage',
  'storage.localFolder': 'Local Folder',
  'save.saved': 'Saved',
  'save.saving': 'Saving…',
  'save.error': 'Save Error',

  // ProjectSwitcher
  'switcher.projects': 'Projects',
  'switcher.selectProject': 'Select project',
  'switcher.untitled': 'Untitled',
  'switcher.yourBooks': 'Your Books ({{count}})',
  'switcher.createNewBook': 'Create New Book',
  'switcher.restoreFromJson': 'Restore from JSON',

  // WelcomeView
  'welcome.switchThemeToLight': 'Switch to light theme',
  'welcome.switchThemeToDark': 'Switch to dark theme',
  'welcome.switchThemeAria': 'Toggle appearance theme',
  'welcome.themeDark': 'Dark',
  'welcome.themeLight': 'Light',
  'welcome.subtitle':
    'An offline writer’s workshop. Your books, chapters, and private notes stay exclusively on your device.',
  'welcome.createBookTitle': 'Create New Book',
  'welcome.createBookDesc': 'Start a fresh manuscript from scratch',
  'welcome.importMdTitle': 'Import Manuscript (.md)',
  'welcome.importMdDesc': 'Automatic chapter splitting by ## headings',
  'welcome.openFolderTitle': 'Open Local Folder',
  'welcome.openFolderDesc': 'Work directly with files on your PC',
  'welcome.restoreJsonTitle': 'Restore from JSON',
  'welcome.restoreJsonDesc': 'Load a project backup file',

  // DashboardView
  'dashboard.switchToLight': 'Switch to light theme',
  'dashboard.switchToDark': 'Switch to dark theme',
  'dashboard.switchThemeAria': 'Toggle theme',
  'dashboard.settingsTitle': 'Settings',
  'dashboard.openSettingsAria': 'Open settings',
  'dashboard.lastChapter': 'Last Chapter',
  'dashboard.editedTime': 'Edited {{time}}',
  'dashboard.continue': 'Continue',
  'dashboard.noChaptersTitle': 'No chapters in the manuscript yet',
  'dashboard.noChaptersDesc':
    'Create your first chapter or import an existing draft from a .md file',
  'dashboard.importMdBtn': 'Import .md',
  'dashboard.createChapterBtn': 'Create Chapter',
  'dashboard.summaryAria': 'Project summary',
  'dashboard.zeroWords': '0 words',
  'dashboard.recentActivity': 'Recent Activity',
  'dashboard.showRecent': 'Show recent',
  'dashboard.showAllEvents': 'All activity',
  'dashboard.noEvents':
    'No local activity yet. Create a part or chapter, or import a .md file — all updates will appear here.',

  // Time & Pluralization labels
  'time.todayAt': 'today, {{time}}',
  'time.yesterdayAt': 'yesterday, {{time}}',
  'unit.part.one': 'part',
  'unit.part.few': 'parts',
  'unit.part.many': 'parts',
  'unit.chapter.one': 'chapter',
  'unit.chapter.few': 'chapters',
  'unit.chapter.many': 'chapters',
  'unit.word.one': 'word',
  'unit.word.few': 'words',
  'unit.word.many': 'words',
  'unit.entity.one': 'entity',
  'unit.entity.few': 'entities',
  'unit.entity.many': 'entities',
  'unit.category.one': 'category',
  'unit.category.few': 'categories',
  'unit.category.many': 'categories',
  'unit.relation.one': 'relation',
  'unit.relation.few': 'relations',
  'unit.relation.many': 'relations',
  'unit.export.one': 'export',
  'unit.export.few': 'exports',
  'unit.export.many': 'exports',
  'unit.proposal.one': 'proposal',
  'unit.proposal.few': 'proposals',
  'unit.proposal.many': 'proposals',
  'unit.event.one': 'event',
  'unit.event.few': 'events',
  'unit.event.many': 'events',
  'unit.entry.one': 'entry',
  'unit.entry.few': 'entries',
  'unit.entry.many': 'entries',

  // SettingsView
  'settings.title': 'Settings',
  'settings.subtitle':
    'Editor appearance, local storage, and project backups',
  'settings.languageTitle': 'Interface Language',
  'settings.languageDesc':
    'Language for menus, tooltips, and studio controls (your book manuscript text is never altered)',
  'settings.languageAria': 'Interface Language',
  'settings.langUk': 'Українська',
  'settings.langEn': 'English',
  'settings.appearanceTitle': 'Editor Theme & Typography',
  'settings.colorTheme': 'Color Theme',
  'settings.themeDarkTitle': 'Dark (Obsidian & Gold)',
  'settings.themeDarkDesc': 'Deep warm background for long writing sessions',
  'settings.themeLightTitle': 'Light (Antique Parchment)',
  'settings.themeLightDesc': 'Warm paper background for daylight writing',
  'settings.manuscriptFont': 'Manuscript Font',
  'settings.fontSerif': 'Editorial Serif',
  'settings.fontSans': 'Clean Sans',
  'settings.fontMono': 'Monospace',
  'settings.fontSize': 'Font Size',
  'settings.lineHeight': 'Line Height',
  'settings.textScale': 'Text Scale',
  'settings.textWidth': 'Column Width',
  'settings.typoAutoCloseTitle': 'Auto-close Typography Menu (30 s)',
  'settings.typoAutoCloseDesc':
    'Close the symbol palette after 30 seconds of inactivity',
  'settings.customCtxTitle': 'Custom Context Menu (Right-click on selection)',
  'settings.customCtxDesc':
    'Show the writer’s context menu when right-clicking selected text. Shift + Right-click always opens the browser menu.',
  'settings.alwaysCtxTitle': 'Always use custom right-click in Manuscript',
  'settings.alwaysCtxDesc':
    'Open the custom writer menu in the manuscript editor even without selected text. Shift + Right-click always opens the browser menu.',
  'settings.previewLabel': 'Live Editor Text Preview',
  'settings.previewSample':
    'In the quiet of the evening study, the opening line of a new book is born — calm, clear, and focused.',

  // Hotkeys section
  'settings.hotkeysTitle': 'Keyboard Shortcuts',
  'settings.hotkeysDesc':
    'Shortcuts are bound to physical keys (working identically across Ukrainian and English keyboard layouts). Click any shortcut to rebind it.',
  'settings.hotkeysReset': 'Reset to Defaults',
  'settings.hotkeysCapturingHint':
    'Press Ctrl / Alt / Shift + key, or Esc to cancel',
  'settings.hotkeysWorkspaceHint': 'Active in the Manuscript workspace',
  'settings.hotkeysPressCombo': 'Press shortcut…',
  'settings.hotkeysMissingMod':
    'Please include Ctrl or Alt in the shortcut (e.g., Ctrl + D).',
  'settings.hotkeysConflict':
    'The shortcut “{{combo}}” is already assigned to “{{action}}”.',
  'hotkey.toggleTypographyMenu': 'Typography & Symbols Menu',
  'hotkey.toggleDrawer': 'Manuscript Navigation & Structure',
  'hotkey.toggleFocusMode': 'Focus Mode',
  'hotkey.toggleSearch': 'Find in Chapter',
  'hotkey.toggleGlobalSearch': 'Global Book Search',

  // Storage & Backups section
  'settings.storageTitle': 'Local Storage & Backups',
  'settings.activeMode': 'Active mode: {{mode}}',
  'settings.storageFsTech':
    'Project files are stored directly in the selected local folder (project.json, manuscript/structure.json, manuscript/chapters/*.md, notes/chapter-notes.json, notes/fragment-notes.json, world/*, history/changelog.jsonl).',
  'settings.storageFsHuman':
    'Project files are saved directly inside the chosen local folder on your computer.',
  'settings.storageIdbTech':
    'Data is automatically saved locally in your browser’s IndexedDB without ever leaving your device.',
  'settings.storageIdbHuman':
    'All your books, worldbuilding, and notes are stored locally on this device without being sent to external servers.',
  'settings.storageFallbackHuman':
    'Direct local folder access is unavailable in this window — your work is safely stored locally on this device.',
  'settings.switchToIdbTech': 'Switch to IndexedDB',
  'settings.switchToIdbHuman': 'Switch to Device Storage',
  'settings.connectLocalFolder': 'Connect Local Folder',
  'settings.backupFolderTitle': 'Backup Folder',
  'settings.backupFolderSelected': 'Selected:',
  'settings.backupFolderNone':
    'Not selected — standard browser download',
  'settings.chooseBackupFolder': 'Choose Backup Folder',
  'settings.resetBackupFolder': 'Reset',
  'settings.saveZipToFolder': 'Save ZIP to Folder',
  'settings.downloadZipBackup': 'Download ZIP Backup',
  'settings.verifyingZip': 'Verifying ZIP…',
  'settings.restoreFromZip': 'Restore from ZIP',
  'settings.exportJsonBackup': 'Export Backup (.json)',
  'settings.restoreProjectFromJson': 'Restore Project from JSON',
  'settings.zipErrorUnchanged': '{{error}} Existing data was not modified.',

  // Linked Document section
  'settings.linkedDocTitle': 'Linked Manuscript Document',
  'settings.linkedDocDescPrefix': 'Bind a single canonical',
  'settings.linkedDocDescOr': 'or',
  'settings.linkedDocDescSuffix':
    'file to this book to pull chapter updates from disk or write clean manuscript text back to the file (private notes, World, and Relations remain untouched).',
  'settings.linkedDocLabel': 'Document:',
  'settings.linkedDocPath': 'Path: {{path}}',
  'settings.linkedDocLastSynced': 'Last synced:',
  'settings.linkedDocAt': 'at',
  'settings.linkedDocDirPush': 'written to file',
  'settings.linkedDocDirPull': 'pulled from file',
  'settings.linkedDocNotSynced': 'Not synced yet',
  'settings.linkedDocEmpty':
    'No external manuscript file is linked to this book yet.',
  'settings.linkedDocChooseBtn': 'Choose Document (.md / .txt)',
  'settings.linkedDocUnlinkBtn': 'Unlink',
  'settings.linkedDocPullBtn': 'Pull from File',
  'settings.linkedDocPushBtn': 'Write to File',
  'settings.linkedDocFallbackSandbox':
    'Direct file access is restricted by the browser sandbox — using one-time file read/download mode.',
  'settings.linkedDocNeedsFile':
    'Please select the linked file (.md / .txt) to read its latest text for synchronization.',

  // Changelog Card
  'settings.changelogTitle': 'Changelog',
  'settings.changelogDescTechPrefix':
    'Step-by-step edit history for world entity fields and relations (“Before → After” format, stored in',
  'settings.changelogDescTechSuffix':
    '). You can roll back any individual field without losing other changes.',
  'settings.changelogDescHuman':
    'Step-by-step edit history of world entities and relations. You can roll back any individual field without losing the rest of your work.',
  'settings.openChangelogBtn': 'Open Changelog',
  'settings.changelogModalTitleProject': 'Changelog: {{title}}',
  'settings.changelogModalTitleFallback': 'Project Changelog',

  // Book Metadata & Danger Zone
  'settings.bookParamsTitle': 'Current Book Settings',
  'settings.bookTitleLabel': 'Book Title',
  'settings.bookAuthorLabel': 'Author',
  'settings.bookDescLabel': 'Book Description',
  'settings.deleteCurrentBookBtn': 'Delete Current Book',
  'settings.saveChangesBtn': 'Save Changes',

  // Technical Details Toggle
  'settings.techDetailsTitle': 'Show technical details',
  'settings.techDetailsDesc':
    'Display technical export identifiers, checksums, file paths, and internal schema codes (for developers and debugging).',

  // Support Author
  'settings.supportTitle': 'Support the Author',
  'settings.supportDesc':
    'Writing Studio PC is a completely offline workshop with no ads or subscriptions. If the app helps you write your books, you can support its ongoing development.',
  'settings.supportBtn': 'Support (Monobank Jar)',

  // Settings Confirm Modals (Linked Pull, Delete Book, ZIP Restore)
  'settings.pullModalTitle': 'Pull chapters from linked document?',
  'settings.pullModalConfirm': 'Pull from File',
  'settings.pullModalFile': 'File:',
  'settings.pullModalTotalChapters': 'Total chapters in file:',
  'settings.pullModalUpdatedCount': 'Existing chapters to update:',
  'settings.pullModalCreatedCount': 'New chapters to add:',
  'settings.pullModalSafeNotice':
    'The World encyclopedia, entity relations, changelog, and private chapter or fragment notes will remain completely untouched.',
  'settings.deleteModalTitle': 'Delete book?',
  'settings.deleteModalDesc':
    'Are you sure you want to permanently delete “{{title}}”, including all of its parts, chapters, and local notes? We recommend exporting a JSON backup first.',
  'settings.deleteModalConfirm': 'Delete Book',
  'settings.zipModalTitle': 'Restore project from ZIP archive?',
  'settings.zipModalConfirm': 'Restore from ZIP',
  'settings.zipModalBook': 'Book:',
  'settings.zipModalDate': 'Archive date:',
  'settings.zipModalIntegrityTech':
    'Integrity verified (CRC-32 + SHA-256)',
  'settings.zipModalIntegrityHuman': 'Archive integrity verified',
  'settings.zipModalOverwriteWarn':
    'A book with this ID (“{{title}}”) already exists in your workspace. Confirming will overwrite it with the version from this ZIP archive.',

  // BookExportCard
  'exportCard.title': 'Export Finished Book',
  'exportCard.descPrefix': 'Compile your manuscript into a clean document (',
  'exportCard.descOrPrint': 'or print-ready',
  'exportCard.descSuffix': ') following the canonical order of parts and chapters.',
  'exportCard.chapterSelection': 'Chapter Selection',
  'exportCard.chapterSelectionAria': 'Chapter filter for book export',
  'exportCard.filterAll': 'All chapters',
  'exportCard.filterReadyOnly': 'Only “Done” chapters',
  'exportCard.optTitlePage': 'Title Page',
  'exportCard.optTitlePageHint': 'Book title, author, and synopsis',
  'exportCard.optToc': 'Table of Contents',
  'exportCard.optTocHint': 'List of parts and chapters at the beginning',
  'exportCard.optPartHeadings': 'Part Headings',
  'exportCard.optPartHeadingsHint': 'Show part titles before chapters',
  'exportCard.optPageBreaks': 'Start Chapters on New Page (HTML / PDF)',
  'exportCard.optPageBreaksHint':
    'Insert a page break before each chapter when printing',
  'exportCard.warnNoReady':
    'No chapters are marked as “Done” yet. Switch the filter to “All chapters” or mark finished chapters in the manuscript.',
  'exportCard.warnNoChapters': 'There are no chapters in this book to export yet.',
  'exportCard.btnMdBusy': 'Building .md…',
  'exportCard.btnMd': 'Download .md',
  'exportCard.btnTxtBusy': 'Building .txt…',
  'exportCard.btnTxt': 'Download .txt',
  'exportCard.btnHtmlBusy': 'Building .html…',
  'exportCard.btnHtml': 'Download .html',
  'exportCard.btnPrintBusy': 'Preparing print…',
  'exportCard.btnPrint': 'Print / PDF',
  'exportCard.privacyNotice':
    'Private chapter notes and fragment notes are never included in book exports.',

  // GlobalSearchModal
  'search.dialogAria': 'Global Book Search',
  'search.placeholder':
    'Search across the entire book: chapters, characters, locations, relations…',
  'search.inputAria': 'Global book search query',
  'search.clearQuery': 'Clear query',
  'search.closeEsc': 'Close (Esc)',
  'search.scopeAll': 'All',
  'search.scopeManuscript': 'Manuscript',
  'search.scopeWorld': 'World',
  'search.scopeRelations': 'Relations',
  'search.indexingChapters': 'Indexing chapters…',
  'search.emptyTitle': 'Global Book Search',
  'search.emptyDesc':
    'Type a word, character name, location, or quote to immediately find matches across all manuscript chapters, world entities, and relations.',
  'search.noResultsTitle': 'No matches found for “{{query}}”',
  'search.noResultsDesc':
    'Try a different search term or switch the scope filter to “All”.',
  'search.badgeChapter': 'Chapter • {{part}}',
  'search.badgeRelation': 'Relation • {{relation}}',
  'search.hintNavigate': 'navigate',
  'search.hintOpen': 'open',
  'search.hintClose': 'close',

  // Modals.tsx
  'modal.closeAria': 'Close modal',
  'modal.cancel': 'Cancel',
  'modal.delete': 'Delete',
  'modal.save': 'Save',
  'modal.createBookTitle': 'Create New Book',
  'modal.bookTitleLabel': 'Book Title *',
  'modal.bookTitlePlaceholder': 'Enter the title of your book',
  'modal.bookAuthorLabel': 'Author (optional)',
  'modal.bookAuthorPlaceholder': 'Name or pen name',
  'modal.bookDescLabel': 'Short Description (optional)',
  'modal.bookDescPlaceholder': 'Genre, premise, or working note for the book',
  'modal.createBookSubmit': 'Create Book',
  'modal.moveChapterTitle': 'Move Chapter',
  'modal.moveChapterPromptPrefix': 'Choose destination part for chapter',
  'modal.moveChapterSubmit': 'Move',
  'modal.mdImportNewBookTitle': 'Import Manuscript (.md)',
  'modal.mdImportIntoBookTitle': 'Import .md into Manuscript',
  'modal.mdImportChangeFile': 'Click to choose a different .md file',
  'modal.mdImportPickFile': 'Choose a manuscript file (.md)',
  'modal.mdImportPickHint':
    'Full UTF-8 support with automatic splitting by ## headings',
  'modal.mdImportErrExt':
    'Please select a .md, .markdown, or .txt file.',
  'modal.mdImportErrEmpty': 'The selected file is empty.',
  'modal.mdImportErrRead':
    'Could not read the file. Please verify it is UTF-8 encoded.',
  'modal.mdImportFallbackNewBook': 'New Book',
  'modal.mdImportNewBookTitleLabel': 'New Book Title *',
  'modal.mdImportFoundH2Prefix': 'Found headings',
  'modal.mdImportSplitAuto':
    'Split automatically by ## headings ({{count}} {{unit}})',
  'modal.mdImportSplitAutoHint':
    'Each second-level heading will become a separate manuscript chapter',
  'modal.mdImportSingle': 'Import as a single chapter',
  'modal.mdImportSingleHint':
    'The entire file will be saved into one chapter: “{{title}}”',
  'modal.mdImportNoH2Prefix': 'No',
  'modal.mdImportNoH2Mid':
    'headings found. The file will be imported as a single chapter:',
  'modal.mdImportTargetPartLabel': 'Where to add imported chapters',
  'modal.mdImportCreateNewPart': '+ Create New Part',
  'modal.mdImportPreviewChapters': 'Chapters preview:',
  'modal.mdImportSubmit': 'Import',
};
