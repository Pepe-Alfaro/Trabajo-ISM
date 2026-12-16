from app.utils.geo import bounding_box, distance_label, haversine_m


def test_haversine_zero_and_known_distance() -> None:
    assert haversine_m(37.88, -4.77, 37.88, -4.77) == 0.0

    # ~0.001 deg latitude is ~111.2 meters
    dist = haversine_m(37.88, -4.77, 37.881, -4.77)
    assert 105.0 < dist < 118.0


def test_bounding_box_contains_points_within_radius() -> None:
    lat, lon = 37.88, -4.77
    min_lat, max_lat, min_lon, max_lon = bounding_box(lat, lon, 500.0)
    assert min_lat < lat < max_lat
    assert min_lon < lon < max_lon

    # ~300 m north-east should be inside the 500 m box
    p_lat, p_lon = 37.882, -4.768
    assert haversine_m(lat, lon, p_lat, p_lon) < 500.0
    assert min_lat <= p_lat <= max_lat
    assert min_lon <= p_lon <= max_lon


def test_distance_label_buckets() -> None:
    assert distance_label(0.0) == "< 50 m"
    assert distance_label(49.9) == "< 50 m"
    assert distance_label(50.0) == "< 100 m"
    assert distance_label(99.9) == "< 100 m"
    assert distance_label(100.0) == "< 200 m"
    assert distance_label(199.9) == "< 200 m"
    assert distance_label(200.0) == "< 500 m"
    assert distance_label(500.0) == "< 500 m"


def test_bounding_box_covers_every_longitude_near_poles_and_antimeridian():
    assert bounding_box(89.9999, 0.0, 500.0)[2:] == (-180.0, 180.0)
    assert bounding_box(0.0, 179.9999, 500.0)[2:] == (-180.0, 180.0)
    assert bounding_box(0.0, -179.9999, 500.0)[2:] == (-180.0, 180.0)
