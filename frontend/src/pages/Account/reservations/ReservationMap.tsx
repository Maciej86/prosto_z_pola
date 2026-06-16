import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Fix domyślnych ikon Leaflet z bundlerem (jak w FieldMapPicker — inaczej marker się nie ładuje).
const icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

/** Leaflet w modalu startuje zanim kontener ma finalny rozmiar → przeliczamy po montażu. */
const InvalidateOnMount = () => {
  const map = useMap();
  useEffect(() => {
    const id = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(id);
  }, [map]);
  return null;
};

/** Mapa READ-ONLY z jednym markerem — podgląd lokalizacji odbioru. Wypełnia rodzica (100%). */
export const ReservationMap = ({ lat, lng }: { lat: number; lng: number }) => (
  <MapContainer center={[lat, lng]} zoom={15} style={{ height: '100%', width: '100%' }}>
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
    <InvalidateOnMount />
    <Marker position={[lat, lng]} icon={icon} />
  </MapContainer>
);
