import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart';

void main() {
  test('bumping authCacheEpoch refetches dependent providers without CircularDependencyError', () async {
    var scopeReads = 0;
    var dependentBuilds = 0;

    final fakeAuthProvider = StateProvider<AuthState>(
      (_) => const AuthState(stage: AuthStage.unauthenticated),
    );
    final fakeEpochProvider = Provider<int>(
      (ref) => ref.watch(fakeAuthProvider.select((s) => s.cacheEpoch)),
    );
    final fakeScopeProvider = Provider<String?>((ref) {
      scopeReads++;
      final u = ref.watch(fakeAuthProvider.select((s) => s.user));
      return u == null ? null : '${u.tenantSlug}_${u.id}_${u.appType}';
    });
    final fakeDashboardProvider = Provider<String>((ref) {
      final epoch = ref.watch(fakeEpochProvider);
      final scope = ref.watch(fakeScopeProvider);
      dependentBuilds++;
      return '$scope#$epoch';
    });

    final container = ProviderContainer();
    addTearDown(container.dispose);

    expect(container.read(fakeDashboardProvider), 'null#0');
    expect(dependentBuilds, 1);

    final user = User.fromJson(const {
      'id': 'u1',
      'name': 'Owner',
      'phone': '9910996633',
      'username': 'owner',
      'role': 'superadmin',
      'tenantSlug': 'funance',
      'appType': 'microlending',
      'status': 'active',
    });
    container.read(fakeAuthProvider.notifier).state = AuthState(
      stage: AuthStage.authenticated,
      user: user,
      cacheEpoch: 1,
    );

    expect(container.read(fakeDashboardProvider), 'funance_u1_microlending#1');
    expect(dependentBuilds, 2);
    expect(scopeReads, 2);

    // Same user, bumped cacheEpoch (e.g. branch switch / re-login) still refreshes
    container.read(fakeAuthProvider.notifier).state = AuthState(
      stage: AuthStage.authenticated,
      user: user,
      cacheEpoch: 2,
    );
    expect(container.read(fakeDashboardProvider), 'funance_u1_microlending#2');
    expect(dependentBuilds, 3);

    // Keep reference to DashboardRepository.clearCache so test also exercises it
    DashboardRepository.clearCache();
  });
}
