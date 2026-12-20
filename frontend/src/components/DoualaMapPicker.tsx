import L from 'leaflet';
import { useEffect, useRef } from 'react';

interface DoualaMapPickerProps {
  lat: number;
  lng: number;
  quartierNom: string;
  onChangePosition: (lat: number, lng: number) => void;
}

const iconeEpingleCobalt = L.divIcon({
  className: 'medassist-pin',
  html: `
    <div style="
      width: 40px; height: 40px; border-radius: 9999px;
      background: #ffffff; border: 2px solid #2340F5;
      box-shadow: 0 8px 20px rgba(35,64,245,0.4);
      display: flex; align-items: center; justify-content: center;
      padding: 4px;
    "><img src="/images/logo-mark.png" alt="MedAssist+" style="width: 100%; height: 100%; object-fit: contain;" /></div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});

/**
 * Carte interactive OpenStreetMap + Leaflet centrée sur Douala (100% gratuite).
 * Permet de poser ou déplacer l'épingle directement sur la maison du patient.
 */
export function DoualaMapPicker({
  lat,
  lng,
  quartierNom,
  onChangePosition,
}: DoualaMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      draggable: true,
      icon: iconeEpingleCobalt,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangePosition(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangePosition(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.flyTo([lat, lng], 14, { duration: 0.6 });
    }
  }, [lat, lng]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#0A1633]/10 bg-[#F3F5FA]">
      <div ref={containerRef} className="h-56 w-full sm:h-64" />
      <div className="border-t border-[#0A1633]/8 bg-white px-4 py-2 text-xs font-medium text-[#0A1633]/75">
        <strong className="font-semibold text-[#0A1633]">Douala · {quartierNom}</strong> — Touchez
        la carte ou déplacez l’épingle pour ajuster votre repère.
      </div>
    </div>
  );
}
