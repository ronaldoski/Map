import { Text, View, Platform } from "react-native";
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
  const WS_URL = 'ws://10.43.170.135:9001/ws/map';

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
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      {loading ? (
        <Text>Chargement...</Text>
      ) : error ? (
        <Text>{error}</Text>
      ) : (
        <Text>{coords ? JSON.stringify(coords) : 'No coords'}</Text>
      )}

      {Platform.OS === 'web' ? (
        <View style={{ width: 300, height: 300, marginTop: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: '#eee' }}>
          <Text>Map not available on web</Text>
        </View>
      ) : MapComponent && region ? (
        <MapComponent
          style={{ width: 300, height: 300, marginTop: 20 }}
          initialRegion={region}
          region={region}
          showsUserLocation={true}
          showsMyLocationButton={true}
        />
      ) : null}
    </View>
  );
}
