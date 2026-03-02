import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Dimensions, Alert, Platform, Linking } from 'react-native';
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import MapViewDirections from 'react-native-maps-directions';
import NetInfo from '@react-native-community/netinfo';


const GOOGLE_MAPS_APIKEY = '';

// --- Helper Function: Calculate Distance (Haversine Formula) ---
const getDistance = (coord1, coord2) => {
  if (!coord1 || !coord2) return 0;
  const toRad = (x) => (x * Math.PI) / 180;
  const R = 6371; // Earth radius in km

  const dLat = toRad(coord2.latitude - coord1.latitude);
  const dLon = toRad(coord2.longitude - coord1.longitude);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(coord1.latitude)) *
    Math.cos(toRad(coord2.latitude)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Returns distance in KM
};

export default function App() {
    
  const [location, setLocation] = useState(null);       // Your Real GPS Location
  const [ghostLocation, setGhostLocation] = useState(null); // The 🛵 position (Now matches YOU)
  const [hub, setHub] = useState(null);                 // The 🏠 Destination
  
  const [distance, setDistance] = useState(0);          // Distance to Hub
  const [speed, setSpeed] = useState(0);                // Speed in km/h
  const mapRef = useRef(null);
  const [isConnected, setIsConnected] = useState(true);

  
//   Monitors network
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
    setIsConnected(state.isConnected);
  });

return () => unsubscribe(); // Cleanup
}, []);                        // Remote control for the map

  // Live GPS Tracking Setup
  useEffect(() => {
    let locationSubscription;

    const startTracking = async () => {
      
    // Request Permissions
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          "Permission Required",
          "We need your location to track movement. Please enable it in settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Platform.OS === 'ios' ? Linking.openURL('app-settings:') : Linking.openSettings() }
          ]
        );
        return;
      }

      // Get initial snapshot so the map loads instantly
      let userLoc = await Location.getCurrentPositionAsync({});
      const initialCoords = {
        latitude: userLoc.coords.latitude,
        longitude: userLoc.coords.longitude,
      };
      
      setLocation(initialCoords);
      setGhostLocation(initialCoords);
      
      // Set a default Hub
      setHub({
        latitude: initialCoords.latitude + 0.005,
        longitude: initialCoords.longitude + 0.005,
      });

      // Start the Live Stream
      locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 2, // Updates every 2 meters or 2 seconds
          timeInterval: 2000,
        },
        (newLocation) => {
          const liveCoords = {
            latitude: newLocation.coords.latitude,
            longitude: newLocation.coords.longitude,
          };
          
          setLocation(liveCoords);
          setGhostLocation(liveCoords); // The rider moves when YOU move

          // Check speed and convert m/s to km/h
          const rawSpeed = newLocation.coords.speed;
          if (rawSpeed && rawSpeed > 0) {
            setSpeed(rawSpeed * 3.6);
          } else {
            setSpeed(0);
          }
        }
      );
    };

    startTracking();

    // stop GPS drain when app closes
    return () => {
      if (locationSubscription) {
        locationSubscription.remove();
      }
    };
  }, []);

  //   Distance calculator for when person or hub moves
  useEffect(() => {
    if (ghostLocation && hub) {
      setDistance(getDistance(ghostLocation, hub));
    }
  }, [ghostLocation, hub]);

  // Tap to move hub function
  const handleMapPress = (e) => {
    const newHub = e.nativeEvent.coordinate;
    setHub(newHub);
  };

  // Loading Screen
  if (!location || !hub || !ghostLocation) {
    return (
      <View style={styles.container}>
        <Text>Loading Live GPS...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        initialRegion={{
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        }}
        onPress={handleMapPress}
      >
        {/* THE HUB (Red Marker) */}
        <Marker coordinate={hub} anchor={{ x: 0.5, y: 0.5 }} title="Delivery Hub">
           <View style={{backgroundColor: 'white', padding: 5, borderRadius: 20, borderWidth: 1, borderColor: 'red'}}>
             <Text>🏠</Text>
           </View>
        </Marker>

        {/* Moving Icon */}
        <Marker 
            coordinate={ghostLocation} 
            title="You (Rider)"
            anchor={{ x: 0.5, y: 0.5 }} 
        >
        <View style={{backgroundColor: 'white', padding: 5, borderRadius: 20, borderWidth: 1, borderColor: 'black'}}>
            <Text style={{fontSize: 20}}>🛵</Text>
        </View>
        </Marker>

        {/* THE GEOFENCE */}
        <Circle 
          center={hub} 
          radius={100} // 100 meters
          strokeWidth={1}
          strokeColor={distance < 0.1 ? "rgba(0, 255, 0, 0.5)" : "rgba(255, 0, 0, 0.5)"}
          fillColor={distance < 0.1 ? "rgba(0, 255, 0, 0.2)" : "rgba(255, 0, 0, 0.2)"}
        />

        {/* THE ROUTE LINE */}
        <MapViewDirections
          origin={ghostLocation}
          destination={hub}
          apikey={GOOGLE_MAPS_APIKEY}
          strokeWidth={4}
          strokeColor="hotpink"
          optimizeWaypoints={true}
          onReady={result => {
            // Auto-zoom the camera to fit the new route when you tap
            mapRef.current.fitToCoordinates(result.coordinates, {
              edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
            });
          }}
        />
      </MapView>

      {!isConnected && (
        <View style={{ backgroundColor: 'red', padding: 10, position: 'absolute', top: 50, width: '100%' }}>
          <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>
          ⚠️ No Internet Connection. Map may not update.
          </Text>
        </View>
      )}

      {/* INFO BOX OVERLAY */}
      <View style={styles.infoBox}>
        <Text style={styles.infoText}>Speed: {speed.toFixed(1)} km/h</Text>
        <Text style={styles.infoText}>Distance: {distance.toFixed(2)} km</Text>
        <Text style={styles.infoText}>
          Status: {distance < 0.1 ? "✅ Arrived in Zone" : "🚚 On the way"}
        </Text>
        <Text style={{fontSize: 10, color: 'gray', marginTop: 5}}>Tap map to move the Hub</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  map: {
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height,
  },
  infoBox: {
    position: 'absolute',
    bottom: 40,
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  infoText: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
});