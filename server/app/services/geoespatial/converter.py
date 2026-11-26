from pathlib import Path
from zipfile import ZipFile

import geopandas as gpd
import pyogrio

from .detector import GeoSpatialDetector
from .exceptions import (
    GeoSpatialError,
    UnsupportedGeoSpatialFormatError,
    InvalidGeoSpatialFileError,
    GeoSpatialConversionError,
)
from .types import (
    GeoSpatialFormat,
    GeoJSONConversionResult,
)


class GeoSpatialConverter:

    TARGET_CRS = "EPSG:4326"

    # Limites iniciais de processamento.
    MAX_UNCOMPRESSED_SIZE = 200 * 1024 * 1024
    MAX_SOURCE_SIZE = 100 * 1024 * 1024
    MAX_FEATURES = 200_000

    @classmethod
    def _resolve_source(
        cls,
        source_path: Path,
        source_format: GeoSpatialFormat,
    ) -> str:

        if source_format not in {
            GeoSpatialFormat.SHAPEFILE,
            GeoSpatialFormat.KMZ,
        }:
            return str(source_path)

        with ZipFile(source_path) as archive:

            entries = [
                item
                for item in archive.infolist()
                if not item.is_dir()
            ]

            total_size = sum(
                item.file_size for item in entries
            )

            if total_size > cls.MAX_UNCOMPRESSED_SIZE:
                raise InvalidGeoSpatialFileError(
                    "Arquivo compactado excede o limite "
                    "de descompactação."
                )

            extension = (
                ".shp"
                if source_format == GeoSpatialFormat.SHAPEFILE
                else ".kml"
            )

            files = [
                item.filename
                for item in entries
                if item.filename.lower().endswith(extension)
            ]

            if len(files) != 1:
                raise InvalidGeoSpatialFileError(
                    "O arquivo compactado deve conter "
                    "exatamente uma camada de origem."
                )

            selected_file = files[0]

            if source_format == GeoSpatialFormat.SHAPEFILE:

                base = selected_file[:-4].lower()

                names = {
                    item.filename.lower()
                    for item in entries
                }

                for required in (".shx", ".dbf", ".prj"):

                    if f"{base}{required}" not in names:
                        raise InvalidGeoSpatialFileError(
                            f"Componente obrigatório ausente: "
                            f"{required}"
                        )

        return (
            f"/vsizip/{source_path.resolve()}"
            f"/{selected_file}"
        )

    @classmethod
    def convert(
        cls,
        source_path: Path,
        output_path: Path,
    ) -> GeoJSONConversionResult:

        source_path = Path(source_path)
        output_path = Path(output_path)

        if not source_path.is_file():
            raise InvalidGeoSpatialFileError(
                "Arquivo de origem não encontrado."
            )

        if output_path.exists():
            raise InvalidGeoSpatialFileError(
                "O arquivo de destino já existe."
            )

        if source_path.stat().st_size > cls.MAX_SOURCE_SIZE:
            raise InvalidGeoSpatialFileError(
                "Arquivo excede o limite de conversão."
            )

        try:

            source_format = GeoSpatialDetector.detect(
                source_path
            )

            if source_format is None:
                raise UnsupportedGeoSpatialFormatError(
                    "Formato geoespacial não suportado."
                )

            source = cls._resolve_source(
                source_path,
                source_format,
            )

            # Identifica as camadas geoespaciais.
            layers = [
                str(name)
                for name, geometry_type
                in pyogrio.list_layers(source)
                if geometry_type is not None
            ]

            if len(layers) != 1:
                raise InvalidGeoSpatialFileError(
                    "O arquivo deve possuir exatamente "
                    "uma camada geoespacial."
                )

            # Limita a quantidade de feições carregadas.
            gdf = gpd.read_file(
                source,
                engine="pyogrio",
                layer=layers[0],
                max_features=cls.MAX_FEATURES + 1,
            )

            if gdf.empty:
                raise InvalidGeoSpatialFileError(
                    "O arquivo não possui feições."
                )

            if len(gdf) > cls.MAX_FEATURES:
                raise InvalidGeoSpatialFileError(
                    "Quantidade de feições excede o "
                    "limite de conversão."
                )

            if gdf.crs is None:
                raise InvalidGeoSpatialFileError(
                    "Sistema de coordenadas não identificado."
                )

            source_crs = str(gdf.crs)

            # Padroniza o sistema de coordenadas.
            gdf = gdf.to_crs(cls.TARGET_CRS)

            # Valida as geometrias.
            invalid = (
                gdf.geometry.isna()
                | gdf.geometry.is_empty
                | ~gdf.geometry.is_valid
            )

            if invalid.any():
                raise InvalidGeoSpatialFileError(
                    f"Foram encontradas {int(invalid.sum())} "
                    "geometrias inválidas, vazias ou ausentes."
                )

            # Identifica os tipos de geometria.
            geometry_types = tuple(
                sorted(
                    gdf.geometry.geom_type.unique().tolist()
                )
            )

            output_path.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            # Exporta para GeoJSON.
            gdf.to_file(
                output_path,
                driver="GeoJSON",
                engine="pyogrio",
                layer_options={"RFC7946": "YES"},
            )

            return GeoJSONConversionResult(
                output_path=output_path,
                source_format=source_format,
                source_crs=source_crs,
                target_crs=cls.TARGET_CRS,
                feature_count=len(gdf),
                geometry_types=geometry_types,
                size_bytes=output_path.stat().st_size,
            )

        except GeoSpatialError:
            raise

        except Exception as exc:

            raise GeoSpatialConversionError(
                "Não foi possível converter o arquivo "
                "geoespacial para GeoJSON."
            ) from exc