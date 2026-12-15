import math

EARTH_RADIUS_M = 6_371_000.0


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in meters between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_M * c


def bounding_box(lat: float, lon: float, radius_m: float) -> tuple[float, float, float, float]:
    """Return (min_lat, max_lat, min_lon, max_lon) bounding box for a radius in meters."""
    d_lat = math.degrees(radius_m / EARTH_RADIUS_M)
    min_lat = max(-90.0, lat - d_lat)
    max_lat = min(90.0, lat + d_lat)

    cos_lat = math.cos(math.radians(lat))
    if min_lat <= -90.0 or max_lat >= 90.0 or abs(cos_lat) < 1e-6:
        return (min_lat, max_lat, -180.0, 180.0)

    d_lon = math.degrees(radius_m / (EARTH_RADIUS_M * cos_lat))
    if d_lon >= 180.0 or lon - d_lon < -180.0 or lon + d_lon > 180.0:
        return (min_lat, max_lat, -180.0, 180.0)

    return (min_lat, max_lat, lon - d_lon, lon + d_lon)


def distance_label(m: float) -> str:
    """Return an approximate distance bucket without exposing exact coordinates (RNF-06)."""
    if m < 50.0:
        return "< 50 m"
    if m < 100.0:
        return "< 100 m"
    if m < 200.0:
        return "< 200 m"
    return "< 500 m"
