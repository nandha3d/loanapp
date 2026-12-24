import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/data/models/collection_entry.dart';

void main() {
  test('collection rows use the geotagged primary point', () {
    final row = CollectionRow.fromJson({
      'id': 'instalment',
      'loan': {
        'id': 'loan',
        'customer': {
          'id': 'customer',
          'collectionPoints': [
            {'latitude': 11, 'longitude': 76},
            {'latitude': '11.45', 'longitude': '77.01', 'isPrimary': true},
          ],
        },
      },
    });
    expect(row.lat, 11.45);
    expect(row.lng, 77.01);
  });

  test('incomplete coordinates do not create a map pin', () {
    expect(
        collectionLocation({
          'lat': 11.0,
          'collectionPoints': [
            {'latitude': 'NaN', 'longitude': 77.0},
            {'longitude': 77.0},
            {'latitude': 0, 'longitude': 0},
          ],
        }),
        isNull);
  });
}
