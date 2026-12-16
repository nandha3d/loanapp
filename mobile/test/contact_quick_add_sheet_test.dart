import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/features/chits/widgets/contact_quick_add_sheet.dart';

void main() {
  testWidgets('ContactQuickAddSheet adapts tabs to kPlayRelease',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: Scaffold(
            body: ContactQuickAddSheet(
              groupId: 'grp-1',
              onAdded: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Quick-Add Members'), findsOneWidget);

    if (kPlayRelease) {
      expect(find.text('Phone Contacts'), findsNothing);
      expect(find.text('Manual Quick-Add'), findsNothing);
      expect(find.text('Quick-Add Member'), findsOneWidget);
    } else {
      expect(find.text('Phone Contacts'), findsOneWidget);
      expect(find.text('Manual Quick-Add'), findsOneWidget);
      await tester.tap(find.text('Manual Quick-Add'));
      await tester.pumpAndSettle();
      expect(find.text('Quick-Add Member'), findsOneWidget);
    }
  });
}
