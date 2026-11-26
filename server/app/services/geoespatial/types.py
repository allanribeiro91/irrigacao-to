from dataclasses import dataclass
from enum import Enum
from pathlib import Path


class GeoSpatialFormat(str, Enum):
    SHAPEFILE = "shapefile"
    GEOJSON = "geojson"
    KML = "kml"
    KMZ = "kmz"
    GEOPACKAGE = "geopackage"


@dataclass(frozen=True)
class GeoJSONConversionResult:
    output_path: Path
    source_format: GeoSpatialFormat
    source_crs: str
    target_crs: str
    feature_count: int
    geometry_types: tuple[str, ...]
    size_bytes: int