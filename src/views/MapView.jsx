import { useEffect, useMemo, useRef, useState } from 'react';
import { useParam } from '../lib/params.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import polyline from '@mapbox/polyline';
import { loadRoutes } from '../lib/data.js';
import { sportColor, SPORT_LABEL } from '../lib/colors.js';
import { Card, CardHead, Chips, PageHead } from '../components/ui.jsx';
import { km } from '../lib/format.js';

// CARTO needs a key on every tile. It's added at build time from the CARTO_API_KEY repo secret.
// Without one, the map shows routes on a plain dark background instead of watermarked tiles.
const KEY = import.meta.env.VITE_CARTO_KEY;
const TILES = `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png?key=${KEY}`;
const ATTR = '&copy; OpenStreetMap &copy; CARTO';

function useMap(ref, opts = {}) {
  const map = useRef(null);
  useEffect(() => {
    if (!ref.current || map.current) return;
    map.current = L.map(ref.current, { zoomControl: false, attributionControl: true, preferCanvas: true, ...opts });
    if (KEY) L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19, detectRetina: true }).addTo(map.current);
    if (opts.zoomControl !== false && !opts.static) L.control.zoom({ position: 'bottomright' }).addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);
  return map;
}

export function RouteMini({ id, color, height = 220, encoded }) {
  const ref = useRef(null);
  const map = useMap(ref, { static: true, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false });
  useEffect(() => {
    let layer;
    (encoded ? Promise.resolve({ [id]: encoded }) : loadRoutes()).then((routes) => {
      if (!map.current || !routes[id]) return;
      const pts = polyline.decode(routes[id]);
      L.polyline(pts, { color, weight: 9, opacity: 0.25 }).addTo(map.current);
      layer = L.polyline(pts, { color, weight: 3.5, opacity: 1 }).addTo(map.current);
      map.current.fitBounds(layer.getBounds(), { padding: [18, 18] });
    });
  }, [id]);
  return <div ref={ref} className="leaf" style={{ height }} />;
}

export default function MapView({ d, go }) {
  const ref = useRef(null);
  const map = useMap(ref);
  const [routes, setRoutes] = useState(null);
  const [sport, setSport] = useParam('sport', 'all');
  const [year, setYear] = useParam('year', 'all');
  const layer = useRef(null);
  const years = useMemo(() => [...new Set(d.activities.map((a) => a.date.slice(0, 4)))].sort().reverse(), [d]);
  const sports = useMemo(() => [...new Set(d.activities.filter((a) => !a.indoor).map((a) => a.sport))], [d]);

  useEffect(() => { loadRoutes().then(setRoutes); }, []);

  const shown = useMemo(() => d.activities.filter((a) => routes?.[a.id] && (sport === 'all' || a.sport === sport) && (year === 'all' || a.date.startsWith(year))), [routes, sport, year]);

  useEffect(() => {
    if (!map.current || !routes) return;
    layer.current?.remove();
    const g = L.featureGroup();
    for (const a of shown) {
      const pl = L.polyline(polyline.decode(routes[a.id]), { color: sportColor(a.sport), weight: 2.2, opacity: 0.45 });
      pl.on('click', () => go('activity/' + a.id));
      pl.bindTooltip(`${a.name} · ${km(a.dist)} km`, { sticky: true });
      g.addLayer(pl);
    }
    g.addTo(map.current);
    layer.current = g;
    if (shown.length) map.current.fitBounds(g.getBounds(), { padding: [30, 30], maxZoom: 13 });
  }, [shown]);

  const dist = shown.reduce((s, a) => s + (a.dist || 0), 0);
  return (
    <div className="page">
      <PageHead title="Route map" sub={`${shown.length} routes · ${km(dist, 0)} km`} />
      <div className="filters">
        <Chips label="Sport" value={sport} onChange={setSport} options={[{ value: 'all', label: 'All' }, ...sports.map((s) => ({ value: s, label: SPORT_LABEL[s], color: sportColor(s) }))]} />
        <Chips label="Year" value={year} onChange={setYear} options={[{ value: 'all', label: 'All years' }, ...years.map((y) => ({ value: y, label: y }))]} />
      </div>
      <Card tone="ride" className="map-full">
        <div ref={ref} className="leaf" style={{ height: 'min(72vh, 720px)' }} />
      </Card>
      <p className="muted small">Tap a route to open the activity. Indoor and virtual sessions have no route.</p>
    </div>
  );
}
