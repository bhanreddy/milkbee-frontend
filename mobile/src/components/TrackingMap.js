import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { IconButton } from './Storefront';
import TrackingMapLink from './TrackingMapLink';

const tileSize = 256;
const tilesUrl = process.env.EXPO_PUBLIC_TRACKING_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const sizeAt = zoom => tileSize * 2 ** zoom;
const zero = { x: 0, y: 0 };

function project({ latitude, longitude }, zoom) {
  const size = sizeAt(zoom);
  const lat = Math.max(-85.05, Math.min(85.05, latitude)) * Math.PI / 180;
  return { x: (longitude + 180) / 360 * size, y: (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * size };
}

export default function TrackingMap({ position, trail = [], live }) {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(16);
  const [offset, setOffset] = useState(zero);
  const [tileStates, setTileStates] = useState(() => new Map());
  const offsetRef = useRef(zero);
  const start = useRef(null);
  const startPan = ({ nativeEvent }) => {
    start.current = { x: nativeEvent.pageX, y: nativeEvent.pageY, offset: offsetRef.current };
  };

  const movePan = ({ nativeEvent }) => {
    if (!start.current) return;
    const { x, y, offset: initial } = start.current;
    offsetRef.current = {
      x: Math.max(-768, Math.min(768, initial.x + nativeEvent.pageX - x)),
      y: Math.max(-768, Math.min(768, initial.y + nativeEvent.pageY - y))
    };
    setOffset(offsetRef.current);
  };

  const { width, height } = dimensions;
  const center = project(position, zoom);
  const left = Math.round(center.x - width / 2 - offset.x);
  const top = Math.round(center.y - height / 2 - offset.y);
  const screenPoint = point => {
    const pixel = project(point, zoom);
    const size = sizeAt(zoom);
    const dx = ((pixel.x - center.x + size * 1.5) % size) - size / 2;
    return { x: center.x + dx - left, y: pixel.y - top };
  };
  const marker = screenPoint(position);
  const segments = [...trail, position].map(screenPoint);
  const metersPerPixel = 40_075_017 * Math.cos(position.latitude * Math.PI / 180) / sizeAt(zoom);
  const diameter = Math.max(26, Math.min(230, 2 * position.accuracy / Math.max(0.01, metersPerPixel)));
  const tiles = [];
  if (width && height) {
    for (let y = Math.floor(top / tileSize); y <= Math.floor((top + height - 1) / tileSize); y++) {
      if (y < 0 || y >= 2 ** zoom) continue;
      for (let x = Math.floor(left / tileSize); x <= Math.floor((left + width - 1) / tileSize); x++) {
        const wrappedX = (x + 2 ** zoom) % 2 ** zoom;
        const uri = tilesUrl.replace('{z}', zoom).replace('{x}', wrappedX).replace('{y}', y);
        tiles.push({ key: `${zoom}/${x}/${y}`, uri, x: x * tileSize - left, y: y * tileSize - top });
      }
    }
  }

  function centerMap() {
    offsetRef.current = zero;
    setOffset(zero);
  }

  function changeZoom(amount) {
    setZoom(value => Math.min(18, Math.max(13, value + amount)));
    centerMap();
  }

  function recordTile(uri, status) {
    setTileStates(current => {
      if (current.get(uri) === status) return current;
      const next = new Map(current);
      next.delete(uri);
      next.set(uri, status);
      if (next.size > 64) next.delete(next.keys().next().value);
      return next;
    });
  }

  const nativeHeaders = Platform.OS === 'web' ? undefined : { 'User-Agent': 'MilkBeeDelivery/1.0 (customer and courier app)' };
  const loaded = tiles.some(tile => tileStates.get(tile.uri) === 'loaded');
  const tileError = tiles.some(tile => tileStates.get(tile.uri) === 'failed');
  return <View style={styles.group}>
    <View style={styles.map} onLayout={({ nativeEvent }) => setDimensions(nativeEvent.layout)}>
      <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true}
        onResponderGrant={startPan} onResponderMove={movePan}>
        {tiles.map(tile => <Image key={tile.key} accessible={false}
          source={{ uri: tile.uri, headers: nativeHeaders }} fadeDuration={0} resizeMode="stretch"
          onError={() => recordTile(tile.uri, 'failed')} onLoad={() => recordTile(tile.uri, 'loaded')}
          style={[styles.tile, { left: tile.x, top: tile.y }]} />)}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {segments.slice(1).map((end, index) => {
            const point = segments[index];
            const dx = end.x - point.x;
            const dy = end.y - point.y;
            const length = Math.hypot(dx, dy);
            if (!length || length > sizeAt(zoom) / 4) return null;
            return <View key={index} style={[styles.trail, { width: length, left: (point.x + end.x - length) / 2,
              top: (point.y + end.y) / 2, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]} />;
          })}
          <View style={[styles.accuracy, { width: diameter, height: diameter, borderRadius: diameter,
            left: marker.x - diameter / 2, top: marker.y - diameter / 2 }]} />
          <View style={[styles.marker, !live && styles.delayed, { left: marker.x - 17, top: marker.y - 17 }]}>
            <Ionicons name={position.heading == null ? 'car' : 'navigate'} size={17} color={Colors.white}
              style={position.heading == null ? undefined : { transform: [{ rotate: `${position.heading - 45}deg` }] }} />
          </View>
        </View>
      </View>
      {!loaded && !tileError ? <View pointerEvents="none" style={styles.loading}>
        <ActivityIndicator size="small" color={Colors.pastureDark} />
        <Text accessibilityLiveRegion="polite" style={styles.feedback}>Loading street map…</Text>
      </View> : null}
      <View style={styles.controls}>
        <IconButton icon="add" label="Zoom in" disabled={zoom >= 18} onPress={() => changeZoom(1)} />
        <IconButton icon="remove" label="Zoom out" disabled={zoom <= 13} onPress={() => changeZoom(-1)} />
        <IconButton icon="locate" label="Center on delivery van" onPress={centerMap} />
      </View>
      <Text accessibilityRole="link" style={styles.attribution}
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {})}>© OpenStreetMap contributors</Text>
    </View>
    {tileError ? <Text style={styles.feedback}>Some map tiles are unavailable.</Text> : null}
    <TrackingMapLink position={position} />
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  map: { height: 284, overflow: 'hidden', borderRadius: 15, backgroundColor: Colors.pastureSoft, borderWidth: 1, borderColor: Colors.pastureBorder },
  tile: { position: 'absolute', width: tileSize, height: tileSize },
  marker: { position: 'absolute', width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.white, backgroundColor: Colors.pastureDark },
  delayed: { backgroundColor: Colors.textMuted },
  accuracy: { position: 'absolute', borderWidth: 1, borderColor: Colors.pastureLight, backgroundColor: Colors.trackingArea },
  trail: { height: 4, marginTop: -2, backgroundColor: Colors.pastureDark, position: 'absolute', borderRadius: 2 },
  controls: { position: 'absolute', right: 9, top: 9, gap: 5 },
  loading: { position: 'absolute', top: 9, left: 9, padding: 7, gap: 5, borderRadius: 6,
    backgroundColor: Colors.surface, flexDirection: 'row', alignItems: 'center' },
  attribution: { position: 'absolute', right: 6, bottom: 5, borderRadius: 3, backgroundColor: Colors.surface, color: Colors.primary, fontSize: 10, padding: 3 },
  feedback: { fontSize: 12, color: Colors.textMuted }
});
