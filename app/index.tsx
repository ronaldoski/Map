import { Text, View, Platform, StyleSheet } from "react-native";
import { useState, useEffect, useRef } from "react";
import { requestForegroundPermissionsAsync, getCurrentPositionAsync } from 'expo-location';

export default function Index() {
  const [coords, setCoords] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [MapComponent, setMapComponent] = useState<any>(null);
  const [region, setRegion] = useState<any>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingRef = useRef<any>(null);
  const WS_URL = 'ws://10.43.170.135:1880/ws/map';

  // dynamic import of react-native-maps (avoid web native-only import)
  useEffect(() => {
    if (Platform.OS !== 'web') {
      import('react-native-maps')
        .then((m) => {
          const MapView = m.default ?? m.MapView ?? m;
          setMapComponent(() => MapView);
        })
        .catch(() => setMapComponent(null));
    }
  }, []);

  // open websocket once on mount
  useEffect(() => {
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket Connected');
      // if we had a pending message (coords arrived before open), send it now
      if (pendingRef.current) {
        try {
          ws.send(JSON.stringify(pendingRef.current));
          pendingRef.current = null;
        } catch (e) {
          console.warn('Failed to send pending message', e);
        }
      }
    };

    ws.onmessage = (ev) => {
      console.log('Received:', ev.data);
    };

    ws.onerror = (ev) => {
      console.warn('WebSocket error', ev);
    };

    ws.onclose = () => {
      console.log('WebSocket closed');
      wsRef.current = null;
    };

    return () => {
      try {
        ws.close();
      } catch (e) {}
      wsRef.current = null;
    };
  }, []);

  // send coords over websocket whenever coords changes
  useEffect(() => {
    if (!coords) return;
    const message = { id: 'bilal', loc: coords };

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(message));
      } catch (e) {
        console.warn('Send failed, buffering', e);
        pendingRef.current = message;
      }
    } else {
      // buffer the last message until socket opens
      pendingRef.current = message;
    }
    setInterval(fetchData, 5000); // fetch data every 5 seconds
  }, [coords]);

  const getCoords = async () => {
    try {
      let { status } = await requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Permission de localisation refusée');
        setLoading(false);
        return null;
      }

      const location = await getCurrentPositionAsync({});
      return location.coords;
    } catch (err) {
      setError('Erreur de géolocalisation');
      setLoading(false);
      return null;
    }
  };

  const fetchData = async () => {
    try {
      const c = await getCoords();
      if (c) {
        setCoords(c);
        setRegion({
          latitude: c.latitude,
          longitude: c.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }
    } catch (err) {
      setError('Erreur lors de la récupération des données');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.statusContainer}>
        {loading ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>Chargement...</Text>
          </View>
        ) : error ? (
          <View style={[styles.statusBox, styles.errorBox]}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : (
          <View style={styles.statusBox}>
            <Text style={styles.coordsText}>
              {coords ? `Lat: ${coords.latitude.toFixed(4)}\nLong: ${coords.longitude.toFixed(4)}` : 'No coords'}
            </Text>
          </View>
        )}
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.webPlaceholder}>
          <Text style={styles.placeholderText}>Map not available on web</Text>
        </View>
      ) : MapComponent && region ? (
        <MapComponent
          style={styles.map}
          initialRegion={region}
          region={region}
          showsUserLocation={true}
          showsMyLocationButton={true}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 16,
  },
  statusContainer: {
    marginBottom: 20,
  },
  statusBox: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  errorBox: {
    backgroundColor: '#ffe5e5',
  },
  statusText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
  },
  coordsText: {
    fontSize: 16,
    color: '#2196f3',
    textAlign: 'center',
    lineHeight: 24,
  },
  map: {
    width: '100%',
    height: 400,
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  webPlaceholder: {
    width: '100%',
    height: 400,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 15,
  },
  placeholderText: {
    fontSize: 16,
    color: '#757575',
  },
});
