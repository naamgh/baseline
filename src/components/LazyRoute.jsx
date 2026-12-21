import { lazy, Suspense } from 'react';

// Leaflet is the heaviest library on the site, so it only loads when a map is on screen.
const RouteMiniImpl = lazy(() => import('../views/MapView.jsx').then((m) => ({ default: m.RouteMini })));

export default function RouteMini(props) {
  return (
    <Suspense fallback={<div className="map-skeleton" style={{ height: props.height || 220 }} />}>
      <RouteMiniImpl {...props} />
    </Suspense>
  );
}
