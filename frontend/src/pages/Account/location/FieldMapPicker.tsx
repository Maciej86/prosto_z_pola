import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Fix domyślnych ikon Leaflet z bundlerem (inaczej marker się nie ładuje).
const icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const POLAND_CENTER: [number, number] = [52.0, 19.0];

type LatLng = { lat: number; lng: number };

/** Wyśrodkowuje mapę, gdy zmieni się `center` (np. po wyborze wyniku wyszukiwania). */
const Recenter = ({ center, zoom }: { center: LatLng | null; zoom: number }) => {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView([center.lat, center.lng], zoom);
  }, [center, zoom, map]);
  return null;
};

/** Klik na mapie stawia pinezkę. */
const ClickToPlace = ({ onChange }: { onChange: (v: LatLng) => void }) => {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
};

/** Mapa z przeciąganą pinezką. Kontrolowana: `value`/`onChange`. `recenterTo` przesuwa widok. */
export const FieldMapPicker = ({
  value,
  onChange,
  recenterTo,
}: {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  recenterTo: LatLng | null;
}) => {
  return (
    <MapContainer
      center={value ? [value.lat, value.lng] : POLAND_CENTER}
      zoom={value ? 14 : 6}
      style={{ height: 360, width: '100%', borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter center={recenterTo ?? value} zoom={14} />
      <ClickToPlace onChange={onChange} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={icon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const m = e.target as L.Marker;
              const p = m.getLatLng();
              onChange({ lat: p.lat, lng: p.lng });
            },
          }}
        />
      )}
    </MapContainer>
  );
};
