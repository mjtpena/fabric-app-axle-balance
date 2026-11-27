import { ClipboardList, FileSpreadsheet, Info, MapPin, Scale, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const navIcons: Record<string, ReactNode> = {
  '/': <SlidersHorizontal />,
  '/sheet': <ClipboardList />,
  '/weighbridge': <Scale />,
  '/stops': <MapPin />,
  '/manifest': <FileSpreadsheet />,
  '/about': <Info />,
};

mountApp(
  {
    ...config,
    nav: config.nav.map((item) => ({
      ...item,
      icon: navIcons[item.to],
    })),
  },
  <App />,
);
