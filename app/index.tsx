import { Text, View, Platform, StyleSheet, TextInput } from "react-native";
import { useState, useEffect, useRef } from "react";
import { requestForegroundPermissionsAsync, getCurrentPositionAsync } from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

type RemotePosition = {
  id: string;
  latitude: number;
  longitude: number;
};

export default function Index() {
  const [coords, setCoords] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pseudo, setPseudo] = useState<string>('');
  const [MapComponent, setMapComponent] = useState<any>(null);
  const [Marker, setMarker] = useState<any>(null);
  const [region, setRegion] = useState<any>(null);
  const [remotePositions, setRemotePositions] = useState<RemotePosition[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const posRef = useRef<WebSocket | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  
  const WS_URL = 'ws://10.43.170.135:1880/ws/positions';
  const WSi = 'ws://10.43.170.135:1880/ws/map';
  
  // Add AsyncStorage functions
  const saveDataToAsyncStorage = async (key: string, data: string) => {
    try {
      if (data) {
        await AsyncStorage.setItem(key, JSON.stringify(data));
        console.log('Pseudo saved:', data);
      }
    } catch (error) {
      console.error('Error saving pseudo:', error);
    }
  };

  const getDataFromAsyncStorage = async (key: string): Promise<string | null> => {
    try {
      const value = await AsyncStorage.getItem(key);
      if (value) {
        return JSON.parse(value);
      }
      return null;
    } catch (error) {
      console.error('Error reading pseudo:', error);
      return null;
    }
  };

  // Import MapView and Marker components
  useEffect(() => {
    
    if (Platform.OS !== 'web') {
      import('react-native-maps').then((m) => {
        setMapComponent(() => m.default ?? m.MapView);
        setMarker(() => m.Marker);
      }).catch((e) => {
        console.error('Failed to load maps:', e);
        setMapComponent(null);
        setMarker(null);
      });
    }
  }, []);

  // WebSocket setup
  useEffect(() => {
    const pos = new WebSocket(WSi);
    posRef.current = pos;
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    // Setup pos WebSocket for sending position
    pos.onopen = () => {
      console.log('Position sending WebSocket connected');
      // Send initial position if available
      if (coords) {
        sendPositionUpdate(coords);
      }
    };

    pos.onerror = (error) => {
      console.error('Position WebSocket Error:', error);
    };

    pos.onclose = () => {
      console.log('Position WebSocket closed');
      posRef.current = null;
    };

    // Setup ws WebSocket for receiving positions
    ws.onopen = () => {
      console.log('Position receiving WebSocket connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('Received position:', data);
        
        if (data && typeof data === 'object' && 'id' in data && 'latitude' in data && 'longitude' in data) {
          setRemotePositions(prev => {
            const filtered = prev.filter(p => p.id !== data.id);
            return [...filtered, data as RemotePosition];
          });
        }
      } catch (e) {
        console.warn('Failed to parse position data:', e);
      }
    };

    ws.onerror = (error) => {
      console.error('Receiving WebSocket Error:', error);
    };

    ws.onclose = () => {
      console.log('Receiving WebSocket closed');
      wsRef.current = null;
    };

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (posRef.current) {
        posRef.current.close();
        posRef.current = null;
      }
    };
  }, []);

  // Modify sendPositionUpdate to use the pseudo
  const sendPositionUpdate = (position: any) => {
    if (!posRef.current || posRef.current.readyState !== WebSocket.OPEN) return;

    const message = {
      id: pseudo || 'anonymous',  // Use stored pseudo or fallback
      latitude: position.latitude,
      longitude: position.longitude
    };

    try {
      posRef.current.send(JSON.stringify(message));
      console.log('Position sent:', message);
    } catch (e) {
      console.warn('Failed to send position:', e);
    }
  };

  // Send position updates when coords change
  useEffect(() => {
    if (coords) {
      sendPositionUpdate(coords);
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
  // Update fetchData interval properly
  useEffect(() => {
    fetchData(); // Initial fetch
    const interval = setInterval(fetchData, 5000);
    
    return () => {
      clearInterval(interval);
    };
  }, []);

  // Load pseudo on component mount
  useEffect(() => {
    const loadPseudo = async () => {
      const savedPseudo = await getDataFromAsyncStorage('pseudo');
      if (savedPseudo) {
        setPseudo(savedPseudo);
      }
    };
    loadPseudo();
  }, []);

  return (
    <View style={styles.container}>
      {/* Pseudo input section */}
      <View style={styles.pseudoContainer}>
        <Text style={styles.label}>Mon pseudo:</Text>
        <TextInput
          style={styles.input}
          value={pseudo}
          onChangeText={(text) => {
            setPseudo(text);
            saveDataToAsyncStorage('pseudo', text);
          }}
          placeholder="Entrer votre pseudo"
        />
      </View>

      {/* Status display */}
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
              {coords ? `Ma position:\nLat: ${coords.latitude.toFixed(4)}\nLong: ${coords.longitude.toFixed(4)}` : 'No coords'}
            </Text>
          </View>
        )}
      </View>

      {/* Map with markers */}
      {Platform.OS === 'web' ? (
        <View style={styles.webPlaceholder}>
          <Text style={styles.placeholderText}>Map not available on web</Text>
        </View>
      ) : MapComponent && Marker && region ? (
        <MapComponent
          style={styles.map}
          initialRegion={region}
          region={region}
          showsUserLocation={true}
          showsMyLocationButton={true}
        >
          {remotePositions.map((pos) => (
            <Marker
              key={pos.id}
              coordinate={{
                latitude: pos.latitude,
                longitude: pos.longitude
              }}
              title={`Utilisateur: ${pos.id}`}
              description={`Lat: ${pos.latitude.toFixed(4)}, Long: ${pos.longitude.toFixed(4)}`}
              pinColor="#FF0000"
            />
          ))}
        </MapComponent>
      ) : null}

      {/* Remote positions list */}
      <View style={styles.remoteContainer}>
        <Text style={styles.sectionTitle}>
          Positions reçues ({remotePositions.length}):
        </Text>
        {remotePositions.map((pos) => (
          <View key={pos.id} style={styles.remotePosition}>
            <Text style={styles.remoteId}>{pos.id}</Text>
            <Text style={styles.remoteCoords}>
              Lat: {pos.latitude.toFixed(4)}{'\n'}
              Long: {pos.longitude.toFixed(4)}
            </Text>
          </View>
        ))}
      </View>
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
  remoteContainer: {
    marginTop: 20,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  remotePosition: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  remoteId: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  remoteCoords: {
    fontSize: 14,
    color: '#666',
  },
  pseudoContainer: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  label: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
  },
  input: {
    height: 40,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#333',
  },
});
