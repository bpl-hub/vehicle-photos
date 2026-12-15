import { createRoot } from 'react-dom/client';
import '../shared/theme.css';
import './field.css';
import { App } from './App';
import { browserTabBarCoversPage } from './viewport';

// Safari on iPhone (not the home-screen app): its tab bar floats over the bottom of the page,
// so the fitted capture screen keeps room for it (idea L).
if (browserTabBarCoversPage(navigator)) document.documentElement.classList.add('fa-ios-tabbar');

createRoot(document.getElementById('root')!).render(<App />);

// Offline app shell (the upload queue itself lives in IndexedDB, not the service worker).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => undefined);
  });
}
