from pathlib import Path, PurePosixPath
from zipfile import ZipFile, BadZipFile

from .types import GeoSpatialFormat
from .exceptions import InvalidGeoSpatialFileError


class GeoSpatialDetector:

    FORMATS = {
        ".geojson": GeoSpatialFormat.GEOJSON,
        ".kml": GeoSpatialFormat.KML,
        ".kmz": GeoSpatialFormat.KMZ,
        ".gpkg": GeoSpatialFormat.GEOPACKAGE,
    }

    @staticmethod
    def detect(
        file_path: Path,
    ) -> GeoSpatialFormat | None:

        extension = file_path.suffix.lower()

        if extension == ".zip":
            if GeoSpatialDetector.is_shapefile_zip(file_path):
                return GeoSpatialFormat.SHAPEFILE

            return None

        return GeoSpatialDetector.FORMATS.get(extension)

    @staticmethod
    def is_shapefile_zip(file_path: Path) -> bool:

        try:
            with ZipFile(file_path) as archive:

                return any(
                    PurePosixPath(item.filename).suffix.lower()
                    == ".shp"
                    for item in archive.infolist()
                    if not item.is_dir()
                )

        except BadZipFile as exc:
            raise InvalidGeoSpatialFileError(
                "Arquivo ZIP inválido."
            ) from exc