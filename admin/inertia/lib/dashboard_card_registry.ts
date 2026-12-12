/** Stable keys shared by the dashboard renderer and its ordering manager. */
export const STATIC_DASHBOARD_CARDS = [
  {
    key: 'system:maps', label: 'Maps', to: '/maps', target: '',
    description: 'View offline maps', icon: 'IconMapRoute', displayOrder: 4,
  },
  {
    key: 'system:translator', label: 'Offline Translator', to: '/offline-translator', target: '',
    description: 'Translate locally with installed language packs', icon: 'IconWorld', displayOrder: 5,
  },
  {
    key: 'system:documents', label: 'Books & Documents', to: '/documents', target: '',
    description: 'Read local PDF and EPUB files from configured Books and Documents storage', icon: 'IconBooks', displayOrder: 6,
  },
  {
    key: 'system:notes', label: 'Notes', to: '/notes', target: '',
    description: 'Create, organize and access your notes offline.', icon: 'IconNotes', displayOrder: 7,
  },
  {
    key: 'system:setup', label: 'Easy Setup', to: '/easy-setup', target: '',
    description: 'Not sure where to start? Use the setup wizard to quickly configure your N.O.M.A.D.!',
    icon: 'IconBolt', displayOrder: 50,
  },
  {
    key: 'system:apps', label: 'Install Apps', to: '/settings/apps', target: '',
    description: 'Not seeing your favorite app? Install it here!', icon: 'IconPlus', displayOrder: 51,
  },
  {
    key: 'system:docs', label: 'Docs', to: '/docs/home', target: '',
    description: 'Read Project N.O.M.A.D. manuals and guides', icon: 'IconHelp', displayOrder: 52,
  },
  {
    key: 'system:settings', label: 'Settings', to: '/settings/system', target: '',
    description: 'Configure your N.O.M.A.D. settings', icon: 'IconSettings', displayOrder: 53,
  },
] as const

export type StaticDashboardCard = (typeof STATIC_DASHBOARD_CARDS)[number]
