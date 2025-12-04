import pytest

from app.core.geodesy import (
    calculate_polygon_area,
    decimal_to_dms,
    parse_dms_coordinate,
    simplify_polygon,
    validate_polygon,
)


class TestParseDms:
    @pytest.mark.parametrize(
        "raw,expected",
        [
            ("48°51'26.87\"N", 48.857464),
            ("48 51 26.87 N", 48.857464),
            ("48:51:26.87", 48.857464),
            ("48°51'26.87\"S", -48.857464),
            ("2°17'40.2\"W", -2.294500),
            ("48", 48.0),
            ("48 30", 48.5),
        ],
    )
    def test_parses_supported_formats(self, raw, expected):
        assert parse_dms_coordinate(raw) == pytest.approx(expected, abs=1e-5)

    def test_rejects_unparseable_input(self):
        with pytest.raises(ValueError):
            parse_dms_coordinate("north-ish")


class TestDecimalToDms:
    def test_round_trips_through_parsing(self):
        assert parse_dms_coordinate(decimal_to_dms(48.857464)) == pytest.approx(
            48.857464, abs=1e-5
        )

    def test_marks_negative_values_south(self):
        assert decimal_to_dms(-48.5).endswith("S")


class TestPolygonArea:
    def test_returns_zero_below_three_points(self):
        assert calculate_polygon_area([(0.0, 0.0), (1.0, 1.0)]) == 0.0

    def test_area_is_positive_for_a_valid_ring(self):
        square = [(16.30, 48.20), (16.31, 48.20), (16.31, 48.21), (16.30, 48.21)]
        assert calculate_polygon_area(square) > 0

    def test_closing_the_ring_does_not_change_the_area(self):
        square = [(16.30, 48.20), (16.31, 48.20), (16.31, 48.21), (16.30, 48.21)]
        closed = square + [square[0]]
        assert calculate_polygon_area(closed) == pytest.approx(
            calculate_polygon_area(square)
        )

    def test_winding_direction_does_not_change_the_area(self):
        square = [(16.30, 48.20), (16.31, 48.20), (16.31, 48.21), (16.30, 48.21)]
        assert calculate_polygon_area(list(reversed(square))) == pytest.approx(
            calculate_polygon_area(square)
        )

    def test_larger_ring_has_larger_area(self):
        small = [(16.30, 48.20), (16.31, 48.20), (16.31, 48.21), (16.30, 48.21)]
        large = [(16.30, 48.20), (16.34, 48.20), (16.34, 48.24), (16.30, 48.24)]
        assert calculate_polygon_area(large) > calculate_polygon_area(small)


class TestPolygonHelpers:
    def test_validate_rejects_too_few_points(self):
        assert validate_polygon([(0.0, 0.0), (1.0, 1.0)]) is False

    def test_validate_accepts_a_simple_square(self):
        assert validate_polygon([(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]) is True

    def test_simplify_drops_collinear_points(self):
        with_midpoint = [(0.0, 0.0), (0.5, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        assert len(simplify_polygon(with_midpoint)) < len(with_midpoint)

    def test_simplify_leaves_short_input_untouched(self):
        pair = [(0.0, 0.0), (1.0, 1.0)]
        assert simplify_polygon(pair) == pair
