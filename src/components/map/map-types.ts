import type { ScoreLabelKey } from "@/config/scoring";

export type MapPlaceMarker = {
  id: string;
  name: string;
  category: {
    slug: string;
    name: string;
  };
  lat: number;
  lng: number;
  score: number | null;
  label_key: ScoreLabelKey;
  label: string;
  color: string;
  icon: string;
  data_limited: boolean;
  contributor_count: number;
};

export type MapCluster = {
  kind: "cluster";
  id: string;
  lat: number;
  lng: number;
  count: number;
};

export type MapItem = MapPlaceMarker | MapCluster;

export type MapAutoFit = {
  key: string;
  places: MapPlaceMarker[];
};

export function isMapCluster(item: MapItem): item is MapCluster {
  return "kind" in item && item.kind === "cluster";
}
