import * as Icons from 'tabler-icons-react';
import HkBadge from '../../components/@hk-badge/@hk-badge';

export const SidebarMenu = [
    {
        group: 'Main',
        contents: [
            {
                name: 'Dashboard',
                icon: <Icons.Template />,
                path: '/dashboard',
            },
        ]
    },
    {
        group: 'Marketing',
        contents: [
            {
                name: 'Campaigns',
                icon: <Icons.Rocket />,
                path: '/campaigns',
            },
            {
                name: 'Post Review',
                icon: <Icons.ListCheck />,
                path: '/post-review',
            },
        ]
    },
    {
        group: 'Agent Tools',
        contents: [
            {
                name: 'Chat',
                icon: <Icons.MessageCircle />,
                path: '/chat',
            },
            {
                name: 'Knowledge Base',
                icon: <Icons.Database />,
                path: '/knowledge',
            },
        ]
    }
]