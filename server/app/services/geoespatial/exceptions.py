class GeoSpatialError(Exception):
    pass


class UnsupportedGeoSpatialFormatError(GeoSpatialError):
    pass


class InvalidGeoSpatialFileError(GeoSpatialError):
    pass


class GeoSpatialConversionError(GeoSpatialError):
    pass