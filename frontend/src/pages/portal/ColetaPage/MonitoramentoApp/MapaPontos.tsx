import { useEffect } from "react";
import { latLngBounds } from "leaflet";
import {
  AttributionControl,
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";

export interface PontoMapa {
  id: number;
  latitude: number;
  longitude: number;
  ativo: boolean;
  rotulo: string;
  /** Cor do marcador; sem ela, verde (ativo) ou cinza. */
  cor?: string;
  onClick?: () => void;
}

// Centro do Tocantins, usado quando não há pontos.
const CENTRO_PADRAO: [number, number] = [-10.18, -48.33];

function Enquadrar({
  pontos,
  zoomPonto = 14,
}: {
  pontos: PontoMapa[];
  zoomPonto?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (pontos.length === 0) return;

    const enquadrar = () => {
      // O mapa pode nascer dentro de um painel ainda em animação:
      // recalcula o tamanho antes de enquadrar os pontos.
      map.invalidateSize();

      if (pontos.length === 1) {
        map.setView([pontos[0].latitude, pontos[0].longitude], zoomPonto);
        return;
      }

      map.fitBounds(
        latLngBounds(pontos.map((ponto) => [ponto.latitude, ponto.longitude])),
        { padding: [28, 28], maxZoom: 15 },
      );
    };

    enquadrar();
    const timer = window.setTimeout(enquadrar, 350);
    return () => window.clearTimeout(timer);
  }, [map, pontos, zoomPonto]);

  return null;
}

export function MapaPontos({
  pontos,
  altura = 260,
  className = "monitoramento-app__mapa",
  zoomPonto = 14,
  compacto = false,
}: {
  pontos: PontoMapa[];
  altura?: number | string;
  className?: string;
  zoomPonto?: number;
  /** Miniatura: sem botões de zoom e só com o crédito obrigatório. */
  compacto?: boolean;
}) {
  return (
    <div className={className} style={{ height: altura }}>
      <MapContainer
        center={CENTRO_PADRAO}
        zoom={6}
        scrollWheelZoom={false}
        zoomControl={!compacto}
        attributionControl={!compacto}
        style={{ height: "100%", width: "100%" }}
      >
        {compacto && <AttributionControl prefix={false} />}

        <TileLayer
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {pontos.map((ponto) => (
          <CircleMarker
            key={ponto.id}
            center={[ponto.latitude, ponto.longitude]}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: ponto.cor ?? (ponto.ativo ? "#107c10" : "#8a8886"),
              fillOpacity: 0.95,
            }}
            eventHandlers={ponto.onClick ? { click: ponto.onClick } : undefined}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {ponto.rotulo}
            </Tooltip>
          </CircleMarker>
        ))}

        <Enquadrar pontos={pontos} zoomPonto={zoomPonto} />
      </MapContainer>
    </div>
  );
}
