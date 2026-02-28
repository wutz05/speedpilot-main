import React, { useMemo, useRef, useEffect, useCallback } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Colors from '@/constants/colors';
import type { FusedPosition } from '@/lib/sensor-fusion';

interface Coordinate {
  latitude: number;
  longitude: number;
  speed?: number;
}

interface MapViewWrapperProps {
  children?: React.ReactNode;
  style?: any;
  initialRegion?: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
  showsUserLocation?: boolean;
  showsMyLocationButton?: boolean;
  customMapStyle?: any[];
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  mapRef?: React.RefObject<any>;
  coordinates?: Coordinate[];
  routeColor?: string;
  colorBySpeed?: boolean;
  showStartEndMarkers?: boolean;
  liveUpdate?: boolean;
  /**
   * Kalman-filtered position + velocity from SensorFusionEngine.
   * When provided the WebView runs a 60 fps dead-reckoning loop that
   * extrapolates the marker between GPS updates, giving buttery-smooth
   * movement without any React re-render overhead.
   */
  fusedLocation?: FusedPosition | null;
}

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || '';

function buildMapHtml(props: {
  center: [number, number];
  zoom: number;
  coordinates: Coordinate[];
  routeColor: string;
  colorBySpeed: boolean;
  scrollEnabled: boolean;
  zoomEnabled: boolean;
  showsUserLocation: boolean;
  showStartEndMarkers: boolean;
  fitBounds: boolean;
  enableLiveUpdates?: boolean;
}): string {
  const {
    center,
    zoom,
    coordinates,
    routeColor,
    colorBySpeed,
    scrollEnabled,
    zoomEnabled,
    showsUserLocation,
    showStartEndMarkers,
    fitBounds,
    enableLiveUpdates = false,
  } = props;

  const coordsJson = JSON.stringify(coordinates);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<link href="https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.css" rel="stylesheet">
<script src="https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.js"></script>
<style>
  * { margin: 0; padding: 0; }
  body { overflow: hidden; background: #000; }
  #map { width: 100vw; height: 100vh; }
  .mapboxgl-ctrl-logo, .mapboxgl-ctrl-attrib { display: none !important; }
  .mapboxgl-ctrl-group { background: #111 !important; border: 1px solid #2A2A2A !important; }
  .mapboxgl-ctrl-group button { background-color: #111 !important; }
  .mapboxgl-ctrl-group button span { filter: invert(1); }
  .user-dot-outer {
    width: 22px; height: 22px; border-radius: 50%;
    background: ${routeColor}30;
    display: flex; align-items: center; justify-content: center;
    animation: pulse-dot 2s ease-out infinite;
  }
  .user-dot-inner {
    width: 14px; height: 14px; border-radius: 50%;
    background: ${routeColor};
    border: 2.5px solid #FFFFFF;
    box-shadow: 0 0 8px ${routeColor}80;
  }
  @keyframes pulse-dot {
    0% { box-shadow: 0 0 0 0 ${routeColor}40; }
    70% { box-shadow: 0 0 0 12px ${routeColor}00; }
    100% { box-shadow: 0 0 0 0 ${routeColor}00; }
  }
  .start-marker {
    width: 12px; height: 12px; border-radius: 50%;
    background: #41BC8B; border: 2px solid #fff;
  }
  .end-marker {
    width: 12px; height: 12px; border-radius: 6px;
    background: #FF5A5A; border: 2px solid #fff;
  }
</style>
</head>
<body>
<div id="map"></div>
<script>
mapboxgl.accessToken = '${MAPBOX_TOKEN}';
var coords = ${coordsJson};
var map = new mapboxgl.Map({
  container: 'map',
  style: 'mapbox://styles/mapbox/dark-v11',
  center: [${center[0]}, ${center[1]}],
  zoom: ${enableLiveUpdates ? 16 : zoom},
  pitch: 0,
  bearing: 0,
  interactive: ${scrollEnabled || zoomEnabled},
  dragPan: ${scrollEnabled},
  scrollZoom: ${zoomEnabled},
  doubleClickZoom: ${zoomEnabled},
  touchZoomRotate: ${zoomEnabled},
  dragRotate: false,
  pitchWithRotate: false,
  attributionControl: false,
  logoPosition: 'bottom-left'
});

map.on('load', function() {
  ${showsUserLocation && coordinates.length === 0 && !enableLiveUpdates ? `
    var outerEl = document.createElement('div');
    outerEl.className = 'user-dot-outer';
    var innerEl = document.createElement('div');
    innerEl.className = 'user-dot-inner';
    outerEl.appendChild(innerEl);
    new mapboxgl.Marker({ element: outerEl, anchor: 'center' })
      .setLngLat([${center[0]}, ${center[1]}])
      .addTo(map);
  ` : ''}

  if (coords.length > 1) {
    var geojsonCoords = coords.map(function(c) { return [c.longitude, c.latitude]; });

    ${colorBySpeed ? `
    var segments = [];
    for (var i = 0; i < coords.length - 1; i++) {
      var speed = coords[i].speed || 0;
      var color;
      if (speed <= 60) { color = '${Colors.speed0to60}'; }
      else if (speed <= 100) { color = '${Colors.speed61to100}'; }
      else if (speed <= 160) { color = '${Colors.speed101to160}'; }
      else if (speed <= 210) { color = '${Colors.speed161to210}'; }
      else { color = '${Colors.speed211plus}'; }
      segments.push({
        coords: [[coords[i].longitude, coords[i].latitude], [coords[i+1].longitude, coords[i+1].latitude]],
        color: color
      });
    }
    segments.forEach(function(seg, idx) {
      map.addSource('route-seg-' + idx, {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: seg.coords } }
      });
      map.addLayer({
        id: 'route-seg-' + idx,
        type: 'line',
        source: 'route-seg-' + idx,
        paint: { 'line-color': seg.color, 'line-width': 4, 'line-opacity': 0.9 }
      });
    });
    ` : `
    map.addSource('route', {
      type: 'geojson',
      data: {
        type: 'Feature', properties: {},
        geometry: { type: 'LineString', coordinates: geojsonCoords }
      }
    });
    map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'route',
      paint: {
        'line-color': '${routeColor}',
        'line-width': 4,
        'line-opacity': 0.9
      }
    });
    `}

    ${showStartEndMarkers ? `
    var startEl = document.createElement('div');
    startEl.className = 'start-marker';
    new mapboxgl.Marker({ element: startEl })
      .setLngLat([coords[0].longitude, coords[0].latitude])
      .addTo(map);

    var endEl = document.createElement('div');
    endEl.className = 'end-marker';
    new mapboxgl.Marker({ element: endEl })
      .setLngLat([coords[coords.length-1].longitude, coords[coords.length-1].latitude])
      .addTo(map);
    ` : ''}

    ${fitBounds ? `
    var lngs = coords.map(function(c) { return c.longitude; });
    var lats = coords.map(function(c) { return c.latitude; });
    var sw = [Math.min.apply(null, lngs), Math.min.apply(null, lats)];
    var ne = [Math.max.apply(null, lngs), Math.max.apply(null, lats)];
    map.fitBounds([sw, ne], { padding: 40, maxZoom: 15, duration: 0 });
    ` : ''}
  }

  ${enableLiveUpdates ? `
  try { window.parent.postMessage('map-ready', '*'); } catch(e) {}
  try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'map-ready'})); } catch(e) {}
  ` : ''}
});

${enableLiveUpdates ? `
// ── Route line ────────────────────────────────────────────────────────────
var liveCoords = [];
var liveSourceAdded = false;
var userMarker = null;

var outerEl = document.createElement('div');
outerEl.className = 'user-dot-outer';
var innerEl = document.createElement('div');
innerEl.className = 'user-dot-inner';
outerEl.appendChild(innerEl);

userMarker = new mapboxgl.Marker({ element: outerEl, anchor: 'center' })
  .setLngLat([${center[0]}, ${center[1]}])
  .addTo(map);

window.addCoords = function(newCoords) {
  if (!newCoords || !newCoords.length) return;
  for (var i = 0; i < newCoords.length; i++) {
    liveCoords.push(newCoords[i]);
  }
  var geojsonCoords = liveCoords.map(function(c) { return [c.longitude, c.latitude]; });
  var geojson = {
    type: 'Feature', properties: {},
    geometry: { type: 'LineString', coordinates: geojsonCoords }
  };
  if (!liveSourceAdded && map.isStyleLoaded()) {
    map.addSource('live-route', {
      type: 'geojson',
      data: geojson,
      lineMetrics: true
    });
    map.addLayer({
      id: 'live-route-glow', type: 'line', source: 'live-route',
      paint: { 'line-color': '${routeColor}', 'line-width': 10, 'line-opacity': 0.15, 'line-blur': 6 }
    });
    map.addLayer({
      id: 'live-route-line', type: 'line', source: 'live-route',
      paint: { 'line-color': '${routeColor}', 'line-width': 4, 'line-opacity': 0.9 }
    });
    liveSourceAdded = true;
  } else if (liveSourceAdded) {
    map.getSource('live-route').setData(geojson);
  }
};

window.addEventListener('message', function(e) {
  if (!e.data) return;
  if (e.data.type === 'add-coords') {
    window.addCoords(e.data.coords);
  } else if (e.data.type === 'set-fused-position') {
    window.setFusedPosition(e.data.lat, e.data.lon, e.data.vx, e.data.vy);
  }
});

// ── 60 fps dead-reckoning marker ──────────────────────────────────────────
//
// The Sensor Fusion Engine in React Native runs a Kalman filter and calls
// window.setFusedPosition() at GPS rate (1–5 Hz).  Each call provides the
// current Kalman-filtered lat/lon plus a velocity vector (vx/vy in m/s).
//
// This RAF loop runs at 60 fps and extrapolates the marker position forward
// using   pos += velocity × dt   between GPS updates (dead reckoning).
// The camera follows with a smooth lerp so it never snaps.
//
// Result: buttery-smooth marker movement even at 1 Hz GPS updates.

var R_EARTH = 6378137;

// Dead-reckoning state (set by setFusedPosition, advanced by RAF loop)
var drLat = ${center[1]};
var drLon = ${center[0]};
var drVx  = 0;   // m/s east
var drVy  = 0;   // m/s north
var drUpdatedAt = Date.now();

// Camera lerp state (trails the marker for a smooth follow effect)
var camLat = ${center[1]};
var camLon = ${center[0]};

var rafPrevTime = null;
var frameCount  = 0;

/**
 * Called from React Native (via injectJavaScript) when a new Kalman
 * filtered position arrives.  Resets the dead-reckoning origin so the
 * next RAF frames continue from the corrected position.
 *
 * @param {number} lat  Kalman-filtered latitude
 * @param {number} lon  Kalman-filtered longitude
 * @param {number} vx   Velocity east  (m/s)
 * @param {number} vy   Velocity north (m/s)
 */
window.setFusedPosition = function(lat, lon, vx, vy) {
  drLat = lat;
  drLon = lon;
  drVx  = vx;
  drVy  = vy;
  drUpdatedAt = Date.now();
};

function renderLoop(now) {
  requestAnimationFrame(renderLoop);

  var dtMs = rafPrevTime !== null ? now - rafPrevTime : 16;
  rafPrevTime = now;
  // Clamp dt to avoid huge jumps after tab backgrounding
  var dt = Math.min(dtMs / 1000, 0.1);

  var speed   = Math.sqrt(drVx * drVx + drVy * drVy); // m/s
  var ageSec  = (Date.now() - drUpdatedAt) / 1000;

  // Only advance position if moving and data is fresh (< 5 s old)
  if (speed > 0.5 && ageSec < 5) {
    var cosLat = Math.cos(drLat * Math.PI / 180);
    drLat += (drVy * dt) * (180 / (Math.PI * R_EARTH));
    drLon += (drVx * dt) * (180 / (Math.PI * R_EARTH * cosLat));
  }

  if (userMarker) {
    userMarker.setLngLat([drLon, drLat]);
  }

  // Smooth camera follow: exponential lerp, ~4× per second convergence
  var alpha = Math.min(1, dt * 4);
  camLat += (drLat - camLat) * alpha;
  camLon += (drLon - camLon) * alpha;

  // Throttle map.setCenter to ~20 fps to avoid excessive style updates
  frameCount++;
  if (frameCount % 3 === 0) {
    map.setCenter([camLon, camLat]);
  }
}

requestAnimationFrame(renderLoop);
` : ''}
</script>
</body>
</html>`;
}

function MapViewWrapperWeb(props: MapViewWrapperProps) {
  const {
    style,
    coordinates = [],
    initialRegion,
    routeColor = Colors.accent,
    colorBySpeed = false,
    scrollEnabled = true,
    zoomEnabled = true,
    showsUserLocation = false,
    showStartEndMarkers = true,
    liveUpdate = false,
    fusedLocation = null,
  } = props;

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const mapReadyRef = useRef(false);
  const lastSentLengthRef = useRef(0);

  const coordsKey = liveUpdate ? 'live' : JSON.stringify(coordinates);

  const html = useMemo(() => {
    const center: [number, number] = [
      initialRegion?.longitude ?? 13.405,
      initialRegion?.latitude ?? 52.52,
    ];
    const zoom = initialRegion
      ? Math.max(1, Math.log2(360 / (initialRegion.longitudeDelta || 0.01))) - 1
      : 13;

    const initCoords = liveUpdate ? [] : coordinates;

    return buildMapHtml({
      center,
      zoom,
      coordinates: initCoords,
      routeColor,
      colorBySpeed,
      scrollEnabled,
      zoomEnabled,
      showsUserLocation,
      showStartEndMarkers,
      fitBounds: initCoords.length > 1,
      enableLiveUpdates: liveUpdate,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRegion?.latitude, initialRegion?.longitude, routeColor, colorBySpeed, scrollEnabled, zoomEnabled, showsUserLocation, showStartEndMarkers, liveUpdate, coordsKey]);

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data === 'map-ready') {
        mapReadyRef.current = true;
        lastSentLengthRef.current = 0;
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    if (!liveUpdate || !mapReadyRef.current || !iframeRef.current?.contentWindow) return;
    if (coordinates.length <= lastSentLengthRef.current) return;

    const newCoords = coordinates.slice(lastSentLengthRef.current);
    lastSentLengthRef.current = coordinates.length;

    iframeRef.current.contentWindow.postMessage({
      type: 'add-coords',
      coords: newCoords,
    }, '*');
  }, [coordinates, liveUpdate]);

  // Send fused position to drive the 60 fps dead-reckoning loop (web)
  useEffect(() => {
    if (!liveUpdate || !mapReadyRef.current || !iframeRef.current?.contentWindow || !fusedLocation) return;
    iframeRef.current.contentWindow.postMessage({
      type: 'set-fused-position',
      lat: fusedLocation.latitude,
      lon: fusedLocation.longitude,
      vx: fusedLocation.vx,
      vy: fusedLocation.vy,
    }, '*');
  }, [fusedLocation, liveUpdate]);

  const setIframeRef = useCallback((el: HTMLIFrameElement | null) => {
    iframeRef.current = el;
    mapReadyRef.current = false;
    lastSentLengthRef.current = 0;
  }, []);

  return (
    <View style={[styles.container, style]}>
      <iframe
        ref={setIframeRef as any}
        srcDoc={html}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          borderRadius: 'inherit',
        } as any}
        title="map"
      />
    </View>
  );
}

function MapViewWrapperNative(props: MapViewWrapperProps) {
  const WebView = require('react-native-webview').default;

  const {
    style,
    coordinates = [],
    initialRegion,
    routeColor = Colors.accent,
    colorBySpeed = false,
    scrollEnabled = true,
    zoomEnabled = true,
    showsUserLocation = false,
    showStartEndMarkers = true,
    liveUpdate = false,
    fusedLocation = null,
  } = props;

  const webViewRef = useRef<any>(null);
  const lastSentLengthRef = useRef(0);
  const mapReadyRef = useRef(false);

  const coordsKey = liveUpdate ? 'live' : JSON.stringify(coordinates);

  const html = useMemo(() => {
    const center: [number, number] = [
      initialRegion?.longitude ?? 13.405,
      initialRegion?.latitude ?? 52.52,
    ];
    const zoom = initialRegion
      ? Math.max(1, Math.log2(360 / (initialRegion.longitudeDelta || 0.01))) - 1
      : 13;

    const initCoords = liveUpdate ? [] : coordinates;

    return buildMapHtml({
      center,
      zoom,
      coordinates: initCoords,
      routeColor,
      colorBySpeed,
      scrollEnabled,
      zoomEnabled,
      showsUserLocation,
      showStartEndMarkers,
      fitBounds: initCoords.length > 1,
      enableLiveUpdates: liveUpdate,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRegion?.latitude, initialRegion?.longitude, routeColor, colorBySpeed, scrollEnabled, zoomEnabled, showsUserLocation, showStartEndMarkers, liveUpdate, coordsKey]);

  // Send raw GPS coordinates to update the route polyline (GPS rate)
  useEffect(() => {
    if (!liveUpdate || !mapReadyRef.current || !webViewRef.current) return;
    if (coordinates.length <= lastSentLengthRef.current) return;

    const newCoords = coordinates.slice(lastSentLengthRef.current);
    lastSentLengthRef.current = coordinates.length;

    const js = `window.addCoords(${JSON.stringify(newCoords)}); true;`;
    webViewRef.current.injectJavaScript(js);
  }, [coordinates, liveUpdate]);

  // Send fused position (Kalman-filtered + velocity) to drive the 60 fps
  // dead-reckoning loop inside the WebView. Called at GPS rate (1–5 Hz).
  useEffect(() => {
    if (!liveUpdate || !mapReadyRef.current || !webViewRef.current || !fusedLocation) return;
    const { latitude, longitude, vx, vy } = fusedLocation;
    const js = `window.setFusedPosition(${latitude}, ${longitude}, ${vx}, ${vy}); true;`;
    webViewRef.current.injectJavaScript(js);
  }, [fusedLocation, liveUpdate]);

  const handleMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'map-ready') {
        mapReadyRef.current = true;
        lastSentLengthRef.current = 0;
      }
    } catch (e) {
      // ignore
    }
  }, []);

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={webViewRef}
        source={{ html }}
        style={styles.webview}
        scrollEnabled={false}
        bounces={false}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['*']}
        mixedContentMode="always"
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        androidLayerType="hardware"
        onMessage={handleMessage}
      />
    </View>
  );
}

export default function MapViewWrapper(props: MapViewWrapperProps) {
  if (Platform.OS === 'web') {
    return <MapViewWrapperWeb {...props} />;
  }
  return <MapViewWrapperNative {...props} />;
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
