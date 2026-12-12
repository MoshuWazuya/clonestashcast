export const navGroups = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/Homepage',
        icon: 'dashboard',
        isActive: false,
        shortcut: ['d', 'd'],
        items: []
      },
      {
        title: 'Product',
        url: '/Product',
        icon: 'product',
        shortcut: ['p', 'p'],
        isActive: false,
        items: []
      },
      {
        title: 'Kanban',
        url: '/Kanban',
        icon: 'kanban',
        shortcut: ['k', 'k'],
        isActive: false,
        items: []
      },
      {
        title: 'Forecasting',
        url: '/forecasting',
        icon: 'trendingUp',
        shortcut: ['f', 'f'],
        isActive: false,
        items: []
      }
    ]
  },
  {
    label: 'Elements',
    items: [
      {
        title: 'Pricing',
        url: '#',
        icon: 'forms',
        isActive: false,
        items: [
          {
            title: 'Markup Rules',
            url: '/dashboard/markup-rules',
            icon: 'list'
           
          },
          {
            title: 'Upload Records',
            url: '/upload-records',
            icon: 'files'
          },
         
        ]
      }
    ]
  },
  {
    label: '',
    items: [
      {
        title: 'Account',
        url: '#',
        icon: 'account',
        isActive: false,
        items: [
          {
            title: 'Profile',
            url: '/dashboard/profile',
            icon: 'profile',
            shortcut: ['m', 'm']
          }
        ]
      }
    ]
  }
];
