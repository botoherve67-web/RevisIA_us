import './globals.css';
import AppNav from '@/components/AppNav';

export const metadata = {
  title: 'RévisIA 2.0 — Apprenez plus intelligemment',
  description: 'Votre espace intelligent pour apprendre, réviser et préparer vos examens avec l’IA.',
  manifest: '/manifest.json',
  applicationName: 'RévisIA',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'RévisIA' },
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' }
};

export const viewport = {
  themeColor: '#101b35',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <AppNav />
        <script
          dangerouslySetInnerHTML={{
            __html: "if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));"
          }}
        />
      </body>
    </html>
  );
}
