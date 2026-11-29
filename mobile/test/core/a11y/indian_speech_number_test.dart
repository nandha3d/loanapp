import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/a11y/voice_assist.dart';

void main() {
  group('formatIndianAmountForSpeech', () {
    test('formats zero in all 6 languages', () {
      expect(formatIndianAmountForSpeech(0, 'en'), '0');
      expect(formatIndianAmountForSpeech(0, 'ta'), 'பூஜ்யம்');
      expect(formatIndianAmountForSpeech(0, 'ml'), 'പൂജ്യം');
      expect(formatIndianAmountForSpeech(0, 'hi'), 'शून्य');
      expect(formatIndianAmountForSpeech(0, 'te'), 'సున్నా');
      expect(formatIndianAmountForSpeech(0, 'kn'), 'ಸೊನ್ನೆ');
    });

    test('emits compound Indian grouping in Tamil & regional scripts', () {
      expect(
        formatIndianAmountForSpeech(94700, 'ta'),
        'தொண்ணூற்று நான்காயிரத்து எழுநூறு',
      );
      expect(
        formatIndianAmountForSpeech(4750000, 'en'),
        '47 lakh 50 thousand',
      );
      expect(formatIndianAmountForSpeech(125000, 'hi'), 'एक लाख पच्चीस हजार');
      expect(
        formatIndianAmountForSpeech(50000, 'ml'),
        'അമ്പതായിരം',
      );
      expect(
        formatIndianAmountForSpeech(100000, 'te'),
        'ఒక లక్ష',
      );
      expect(
        formatIndianAmountForSpeech(2500, 'kn'),
        'ಎರಡು ಸಾವಿರದ ಐನೂರು',
      );
    });
  });
}
