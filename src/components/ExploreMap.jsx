import { useEffect, useRef, useState } from "react";
import * as mapboxgl from "mapbox-gl/esm";
import "mapbox-gl/dist/mapbox-gl.css";
import "./ExploreMap.css";

const ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim();
const SOURCE_ID = "explore-centres";
const PIN_LAYER_ID = "explore-centre-pins";
const COUNT_LAYER_ID = "explore-centre-counts";

function centreFeatures(centres) {
  return {
    type: "FeatureCollection",
    features: centres.map(({ id, name, count, lat, lng }) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { id, name, count },
    })),
  };
}

function fitCentres(map, centres) {
  if (!centres.length || !map.getContainer().clientWidth) return false;
  const bounds = new mapboxgl.LngLatBounds();
  centres.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
  map.fitBounds(bounds, { padding: 35, maxZoom: 12, duration: 0 });
  return true;
}

function centreLabel(centre) {
  return `${centre.name} · ${centre.count} ${centre.count === 1 ? "session" : "sessions"}`;
}

export default function ExploreMap({ centres, focusedCentreId, onSelectCentre, onClearSelection, onBoundsChange, visible, fitKey }) {
  const elementRef = useRef(null);
  const mapRef = useRef(null);
  const hoverPopupRef = useRef(null);
  const focusPopupRef = useRef(null);
  const centresRef = useRef(centres);
  const focusedCentreRef = useRef(focusedCentreId);
  const callbacksRef = useRef({ onSelectCentre, onClearSelection, onBoundsChange });
  const initialFitRef = useRef(false);
  const pendingFitRef = useRef(false);
  const fitKeyRef = useRef(fitKey);
  const [mapError, setMapError] = useState("");
  centresRef.current = centres;
  focusedCentreRef.current = focusedCentreId;
  callbacksRef.current = { onSelectCentre, onClearSelection, onBoundsChange };

  useEffect(() => {
    if (!ACCESS_TOKEN) return undefined;
    let map;
    let resizeObserver;
    let disposed = false;
    try {
      map = new mapboxgl.Map({
        accessToken: ACCESS_TOKEN,
        container: elementRef.current,
        style: "mapbox://styles/mapbox/light-v11",
        center: [-79.42, 43.70],
        zoom: 10,
        scrollZoom: true,
      });
      map.scrollZoom.setWheelZoomRate(1 / 350);
      hoverPopupRef.current = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 20 });
      focusPopupRef.current = new mapboxgl.Popup({ closeOnClick: false, offset: 20 });
      focusPopupRef.current.on("close", () => {
        if (!disposed && focusedCentreRef.current) callbacksRef.current.onClearSelection();
      });
      map.on("load", () => {
        if (disposed) return;
        map.addSource(SOURCE_ID, { type: "geojson", data: centreFeatures(centresRef.current) });
        map.addLayer({
          id: PIN_LAYER_ID,
          type: "circle",
          source: SOURCE_ID,
          paint: {
            "circle-radius": 18,
            "circle-color": ["case", ["==", ["get", "id"], focusedCentreRef.current || ""], "#e27437", "#175584"],
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 3,
            "circle-opacity": 1,
          },
        });
        map.addLayer({
          id: COUNT_LAYER_ID,
          type: "symbol",
          source: SOURCE_ID,
          layout: {
            "text-field": ["to-string", ["get", "count"]],
            "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
            "text-size": 13,
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: { "text-color": "#ffffff" },
        });
        map.on("click", (event) => {
          if (!map.getLayer(PIN_LAYER_ID)) return;
          const feature = map.queryRenderedFeatures(event.point, { layers: [COUNT_LAYER_ID, PIN_LAYER_ID] })[0];
          const id = feature?.properties?.id;
          if (id) {
            hoverPopupRef.current?.remove();
            callbacksRef.current.onSelectCentre(id);
          } else if (focusedCentreRef.current) {
            callbacksRef.current.onClearSelection();
          }
        });
        map.on("mouseenter", PIN_LAYER_ID, (event) => {
          const feature = event.features?.[0];
          if (!feature) return;
          map.getCanvas().style.cursor = "pointer";
          hoverPopupRef.current
            ?.setLngLat(feature.geometry.coordinates)
            .setText(centreLabel(feature.properties))
            .addTo(map);
        });
        map.on("mouseleave", PIN_LAYER_ID, () => {
          map.getCanvas().style.cursor = "";
          hoverPopupRef.current?.remove();
        });
        if (!initialFitRef.current || pendingFitRef.current) {
          const fitted = fitCentres(map, centresRef.current);
          initialFitRef.current = initialFitRef.current || fitted;
          if (fitted) pendingFitRef.current = false;
        }
      });
      map.on("moveend", () => {
        const bounds = map.getBounds();
        callbacksRef.current.onBoundsChange({
          north: bounds.getNorth(), south: bounds.getSouth(),
          east: bounds.getEast(), west: bounds.getWest(),
        });
      });
      map.on("error", (event) => {
        if (/401|403|access token|unauthorized|forbidden/i.test(event.error?.message || "")) {
          setMapError("The map could not be loaded. Please check the Mapbox access token.");
        }
      });
      mapRef.current = map;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (!elementRef.current?.clientWidth || !mapRef.current) return;
          mapRef.current.resize();
          if (!initialFitRef.current || pendingFitRef.current) {
            const fitted = fitCentres(mapRef.current, centresRef.current);
            initialFitRef.current = initialFitRef.current || fitted;
            if (fitted) pendingFitRef.current = false;
          }
        });
        resizeObserver.observe(elementRef.current);
      }
    } catch {
      setMapError("The map could not be loaded in this browser.");
    }
    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      hoverPopupRef.current?.remove();
      focusPopupRef.current?.remove();
      map?.remove();
      mapRef.current = null;
      initialFitRef.current = false;
      pendingFitRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource(SOURCE_ID);
    if (source) source.setData(centreFeatures(centres));
    if (map && !initialFitRef.current) initialFitRef.current = fitCentres(map, centres);
  }, [centres]);

  useEffect(() => {
    if (fitKeyRef.current === fitKey) return;
    fitKeyRef.current = fitKey;
    const map = mapRef.current;
    const fitted = map?.loaded() && fitCentres(map, centres);
    if (fitted) initialFitRef.current = true;
    pendingFitRef.current = !fitted;
  }, [fitKey, centres]);

  useEffect(() => {
    if (!visible || !mapRef.current) return undefined;
    const timer = window.setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      map.resize();
      if (!initialFitRef.current || pendingFitRef.current) {
        const fitted = fitCentres(map, centres);
        initialFitRef.current = initialFitRef.current || fitted;
        if (fitted) pendingFitRef.current = false;
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [visible, centres]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer(PIN_LAYER_ID)) return;
    map.setPaintProperty(PIN_LAYER_ID, "circle-color", [
      "case", ["==", ["get", "id"], focusedCentreId || ""], "#e27437", "#175584",
    ]);
    const centre = centres.find(({ id }) => id === focusedCentreId);
    if (!centre) {
      focusPopupRef.current?.remove();
      return;
    }
    map.flyTo({ center: [centre.lng, centre.lat], zoom: Math.max(map.getZoom(), 12), essential: true });
    focusPopupRef.current?.setLngLat([centre.lng, centre.lat]).setText(centreLabel(centre)).addTo(map);
  }, [focusedCentreId, centres]);

  return (
    <>
      <div className="explore-map-canvas" ref={elementRef} aria-label="Map of matching community centres" />
      {(!ACCESS_TOKEN || mapError) && (
        <div className="explore-map-unavailable" role="status">
          <strong>Map unavailable</strong>
          <span>{mapError || "The map has not been configured yet. You can still browse the session list."}</span>
        </div>
      )}
    </>
  );
}
