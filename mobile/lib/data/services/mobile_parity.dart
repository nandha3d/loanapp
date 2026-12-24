import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

final mobileParityProvider =
    FutureProvider.autoDispose<Set<String>>((ref) async {
  final user = ref.watch(authControllerProvider).user;
  if (kPlayRelease || user == null || user.role == UserRole.agent) return {};
  final response =
      await ref.watch(dioProvider).get<Map<String, dynamic>>(Endpoints.me);
  final flags = response.data?['data']?['mobileParity'] as Map?;
  return {
    if (user.appType == AppType.autofinance && flags?['office'] == true &&
        flags?['activeBranch'] == true) 'office',
    if (flags?['imports'] == true &&
        flags?['activeBranch'] == true &&
        !AppType.userIsChit(user))
      'imports',
    if (flags?['requests'] == true && user.role == UserRole.superadmin)
      'requests',
    if (flags?['journals'] == true) 'journals',
  };
});
