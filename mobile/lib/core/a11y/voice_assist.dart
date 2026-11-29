import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:hive_flutter/hive_flutter.dart';

const _kPrefsBox = 'prefs';
const _kVoiceKey = 'voice_assist_enabled';

/// Voice guidance for low-literacy users.
///
/// Primary path: flutter_tts — speaks unconditionally when the toggle is on,
/// no TalkBack/VoiceOver setup needed. Language follows the app language
/// (en/ta/hi/te/kn/ml → BCP-47 locales).
///
/// Fallback: if the platform TTS engine fails to initialise (no engine,
/// emulator without voices), we degrade to SemanticsService.announce, which
/// still speaks when a screen reader is active. Either way speak() never
/// throws — voice is best-effort.
class VoiceAssistController extends StateNotifier<bool> {
  VoiceAssistController() : super(false) {
    _hydrate();
  }

  FlutterTts? _tts;
  bool _ttsReady = false;

  static const _localeMap = <String, String>{
    'en': 'en-IN',
    'ta': 'ta-IN',
    'hi': 'hi-IN',
    'te': 'te-IN',
    'kn': 'kn-IN',
    'ml': 'ml-IN',
  };

  Future<void> _hydrate() async {
    final box = await _openBox();
    state = (box.get(_kVoiceKey) as bool?) ?? false;
    if (state) await _initTts();
  }

  Future<Box<dynamic>> _openBox() async {
    if (Hive.isBoxOpen(_kPrefsBox)) {
      return Hive.box(_kPrefsBox);
    }
    return Hive.openBox(_kPrefsBox);
  }

  Future<void> _initTts() async {
    if (_ttsReady) return;
    try {
      final tts = FlutterTts();
      await tts.setSpeechRate(0.5);
      await tts.setVolume(1.0);
      await tts.awaitSpeakCompletion(false);
      _tts = tts;
      _ttsReady = true;
    } catch (_) {
      _tts = null;
      _ttsReady = false; // SemanticsService fallback
    }
  }

  Future<void> setEnabled(bool v) async {
    state = v;
    final box = await _openBox();
    await box.put(_kVoiceKey, v);
    if (v) await _initTts();
  }

  /// Set the spoken language to match the app language code (en/ta/hi/...).
  Future<void> setLanguageCode(String code) async {
    final locale = _localeMap[code] ?? 'en-IN';
    try {
      await _tts?.setLanguage(locale);
    } catch (_) {
      // engine may not have this voice — keep previous language
    }
  }

  /// Announce a phrase if voice-assist is on. Never throws.
  Future<void> speak(String phrase) async {
    if (!state) return;
    if (phrase.trim().isEmpty) return;
    if (_ttsReady && _tts != null) {
      try {
        await _tts!.stop();
        await _tts!.speak(phrase);
        return;
      } catch (_) {
        // fall through to semantics announce
      }
    }
    // ignore: deprecated_member_use
    SemanticsService.announce(phrase, TextDirection.ltr);
  }
}

final voiceAssistProvider =
    StateNotifierProvider<VoiceAssistController, bool>((ref) {
  return VoiceAssistController();
});

/// Convenience: read voice service without watching.
extension VoiceRefX on WidgetRef {
  void speak(String phrase) {
    read(voiceAssistProvider.notifier).speak(phrase);
  }
}

/// Converts rupee amounts into natural spoken Indian grouping in the active
/// language (`en`, `ta`, `ml`, `hi`, `te`, `kn`), emitting full compound words
/// in regional Indian languages (e.g. ta 94700 ->
/// "தொண்ணூற்று நான்காயிரத்து எழுநூறு") instead of digit-by-digit reading.
String formatIndianAmountForSpeech(num amount, String langCode) {
  final n = amount.isFinite ? amount.round().clamp(0, 999999999) : 0;
  final code = langCode.toLowerCase().length >= 2
      ? langCode.toLowerCase().substring(0, 2)
      : 'en';
  switch (code) {
    case 'ta':
      return _formatTamil(n);
    case 'ml':
      return _formatMalayalam(n);
    case 'hi':
      return _formatHindi(n);
    case 'te':
      return _formatTelugu(n);
    case 'kn':
      return _formatKannada(n);
    default:
      return _formatEnglishIndian(n);
  }
}

String _formatEnglishIndian(int n) {
  if (n == 0) return '0';
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    parts.add('$crores crore');
    rem %= 10000000;
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    parts.add('$lakhs lakh');
    rem %= 100000;
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    parts.add('$thousands thousand');
    rem %= 1000;
  }
  final hundreds = rem ~/ 100;
  if (hundreds > 0) {
    parts.add('$hundreds hundred');
    rem %= 100;
  }
  if (rem > 0) parts.add('$rem');
  return parts.join(' ');
}

const _taUnits = [
  'பூஜ்யம்',
  'ஒன்று',
  'இரண்டு',
  'மூன்று',
  'நான்கு',
  'ஐந்து',
  'ஆறு',
  'ஏழு',
  'எட்டு',
  'ஒன்பது',
];
const _taTeens = [
  'பத்து',
  'பதினொன்று',
  'பன்னிரண்டு',
  'பதின்மூன்று',
  'பதினான்கு',
  'பதினைந்து',
  'பதினாறு',
  'பதினேழு',
  'பதினெட்டு',
  'பத்தொன்பது',
];
const _taTensExact = [
  '',
  '',
  'இருபது',
  'முப்பது',
  'நாற்பது',
  'ஐம்பது',
  'அறுபது',
  'எழுபது',
  'எண்பது',
  'தொண்ணூறு',
];
const _taTensCont = [
  '',
  '',
  'இருபத்து',
  'முப்பத்து',
  'நாற்பத்து',
  'ஐம்பத்து',
  'அறுபத்து',
  'எழுபத்து',
  'எண்பத்து',
  'தொண்ணூற்று',
];
const _taHundredsExact = [
  '',
  'நூறு',
  'இருநூறு',
  'முன்னூறு',
  'நானூறு',
  'ஐந்நூறு',
  'அறுநூறு',
  'எழுநூறு',
  'எண்ணூறு',
  'தொள்ளாயிரம்',
];
const _taHundredsCont = [
  '',
  'நூற்று',
  'இருநூற்று',
  'முன்னூற்று',
  'நானூற்று',
  'ஐந்நூற்று',
  'அறுநூற்று',
  'எழுநூற்று',
  'எண்ணூற்று',
  'தொள்ளாயிரத்து',
];

String _taUnder100(int n) {
  if (n < 10) return _taUnits[n];
  if (n < 20) return _taTeens[n - 10];
  final t = n ~/ 10;
  final u = n % 10;
  return u == 0 ? _taTensExact[t] : '${_taTensCont[t]} ${_taUnits[u]}';
}

String _taJoinThousand(int k, bool hasRem) {
  if (k == 1) return hasRem ? 'ஆயிரத்து' : 'ஆயிரம்';
  final tail = hasRem ? '\u0BBEயிரத்து' : '\u0BBEயிரம்';
  if (k == 90) return 'தொண்ணூற்ற$tail';
  final stem = _taUnder100(k);
  final trimmed = stem.endsWith('\u0BC1')
      ? stem.substring(0, stem.length - 1)
      : stem;
  return '$trimmed$tail';
}

String _taUnder1000(int n) {
  final h = n ~/ 100;
  final r = n % 100;
  if (h == 0) return _taUnder100(r);
  if (r == 0) return _taHundredsExact[h];
  return '${_taHundredsCont[h]} ${_taUnder100(r)}';
}

String _formatTamil(int n) {
  if (n == 0) return _taUnits[0];
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    rem %= 10000000;
    final prefix = crores == 1 ? 'ஒரு' : _formatTamil(crores);
    parts.add('$prefix ${rem > 0 ? 'கோடியே' : 'கோடி'}');
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    rem %= 100000;
    final prefix = lakhs == 1 ? 'ஒரு' : _taUnder100(lakhs);
    parts.add('$prefix ${rem > 0 ? 'லட்சத்து' : 'லட்சம்'}');
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    rem %= 1000;
    parts.add(_taJoinThousand(thousands, rem > 0));
  }
  if (rem > 0) parts.add(_taUnder1000(rem));
  return parts.join(' ');
}

const _mlUnits = [
  'പൂജ്യം',
  'ഒന്ന്',
  'രണ്ട്',
  'മൂന്ന്',
  'നാല്',
  'അഞ്ച്',
  'ആറ്',
  'ഏഴ്',
  'എട്ട്',
  'ഒമ്പത്',
];
const _mlTeens = [
  'പത്ത്',
  'പതിനൊന്ന്',
  'പന്ത്രണ്ട്',
  'പതിമൂന്ന്',
  'പതിനാല്',
  'പതിനഞ്ച്',
  'പതിനാറ്',
  'പതിനേഴ്',
  'പതിനെട്ട്',
  'പത്തൊമ്പത്',
];
const _mlTensExact = [
  '',
  '',
  'ഇരുപത്',
  'മുപ്പത്',
  'നാൽപ്പത്',
  'അമ്പത്',
  'അറുപത്',
  'എഴുപത്',
  'എൺപത്',
  'തൊണ്ണൂറ്',
];
const _mlTensCont = [
  '',
  '',
  'ഇരുപത്തി',
  'മുപ്പത്തി',
  'നാൽപ്പത്തി',
  'അമ്പത്തി',
  'അറുപത്തി',
  'എഴുപത്തി',
  'എൺപത്തി',
  'തൊണ്ണൂറ്റി',
];
const _mlHundredsExact = [
  '',
  'നൂറ്',
  'ഇരുന്നൂറ്',
  'മുന്നൂറ്',
  'നാനൂറ്',
  'അഞ്ഞൂറ്',
  'അറുന്നൂറ്',
  'എഴുന്നൂറ്',
  'എണ്ണൂറ്',
  'തൊള്ളായിരം',
];
const _mlHundredsCont = [
  '',
  'നൂറ്റി',
  'ഇരുന്നൂറ്റി',
  'മുന്നൂറ്റി',
  'നാനൂറ്റി',
  'അഞ്ഞൂറ്റി',
  'അറുന്നൂറ്റി',
  'എഴുന്നൂറ്റി',
  'എണ്ണൂറ്റി',
  'തൊള്ളായിരത്തി',
];

String _mlUnder100(int n) {
  if (n < 10) return _mlUnits[n];
  if (n < 20) return _mlTeens[n - 10];
  final t = n ~/ 10;
  final u = n % 10;
  return u == 0 ? _mlTensExact[t] : '${_mlTensCont[t]} ${_mlUnits[u]}';
}

String _mlJoinThousand(int k, bool hasRem) {
  if (k == 1) return hasRem ? 'ആയിരത്തി' : 'ആയിരം';
  if (k == 10) return hasRem ? 'പതിനായിരത്തി' : 'പതിനായിരം';
  final tail = hasRem ? '\u0D3Eയിരത്തി' : '\u0D3Eയിരം';
  final stem = _mlUnder100(k);
  final trimmed = stem.endsWith('\u0D4D')
      ? stem.substring(0, stem.length - 1)
      : stem;
  return '$trimmed$tail';
}

String _mlUnder1000(int n) {
  final h = n ~/ 100;
  final r = n % 100;
  if (h == 0) return _mlUnder100(r);
  if (r == 0) return _mlHundredsExact[h];
  return '${_mlHundredsCont[h]} ${_mlUnder100(r)}';
}

String _formatMalayalam(int n) {
  if (n == 0) return _mlUnits[0];
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    rem %= 10000000;
    final prefix = crores == 1 ? 'ഒരു' : _formatMalayalam(crores);
    parts.add('$prefix കോടി');
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    rem %= 100000;
    final prefix = lakhs == 1 ? 'ഒരു' : _mlUnder100(lakhs);
    parts.add('$prefix ${rem > 0 ? 'ലക്ഷത്തി' : 'ലക്ഷം'}');
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    rem %= 1000;
    parts.add(_mlJoinThousand(thousands, rem > 0));
  }
  if (rem > 0) parts.add(_mlUnder1000(rem));
  return parts.join(' ');
}

const _hiUnder100 = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानबे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
];

String _formatHindi(int n) {
  if (n == 0) return _hiUnder100[0];
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    rem %= 10000000;
    final prefix = crores < 100 ? _hiUnder100[crores] : _formatHindi(crores);
    parts.add('$prefix करोड़');
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    rem %= 100000;
    parts.add('${_hiUnder100[lakhs]} लाख');
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    rem %= 1000;
    parts.add('${_hiUnder100[thousands]} हजार');
  }
  final hundreds = rem ~/ 100;
  if (hundreds > 0) {
    rem %= 100;
    parts.add('${_hiUnder100[hundreds]} सौ');
  }
  if (rem > 0) parts.add(_hiUnder100[rem]);
  return parts.join(' ');
}

const _teUnits = [
  'సున్నా', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది',
];
const _teMod = [
  '', 'ఒక', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది',
];
const _teTeens = [
  'పది', 'పదకొండు', 'పన్నెండు', 'పదమూడు', 'పద్నాలుగు', 'పదిహేను', 'పదహారు', 'పదిహేడు', 'పద్దెనిమిది', 'పందొమ్మిది',
];
const _teTens = [
  '', '', 'ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై', 'ఎనభై', 'తొంభై',
];

String _teUnder100(int n) {
  if (n < 10) return _teUnits[n];
  if (n < 20) return _teTeens[n - 10];
  final t = n ~/ 10;
  final u = n % 10;
  return u == 0 ? _teTens[t] : '${_teTens[t]} ${_teUnits[u]}';
}

String _formatTelugu(int n) {
  if (n == 0) return _teUnits[0];
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    rem %= 10000000;
    if (crores == 1) {
      parts.add('ఒక కోటి');
    } else {
      final prefix = crores < 100 ? _teUnder100(crores) : _formatTelugu(crores);
      parts.add('$prefix ${rem > 0 ? 'కోట్ల' : 'కోట్లు'}');
    }
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    rem %= 100000;
    if (lakhs == 1) {
      parts.add('ఒక లక్ష');
    } else {
      parts.add('${_teUnder100(lakhs)} ${rem > 0 ? 'లక్షల' : 'లక్షలు'}');
    }
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    rem %= 1000;
    if (thousands == 1) {
      parts.add('వెయ్యి');
    } else {
      parts.add('${_teUnder100(thousands)} ${rem > 0 ? 'వేల' : 'వేలు'}');
    }
  }
  final hundreds = rem ~/ 100;
  if (hundreds > 0) {
    rem %= 100;
    if (hundreds == 1) {
      parts.add(rem > 0 ? 'నూట' : 'వంద');
    } else {
      parts.add('${_teMod[hundreds]} ${rem > 0 ? 'వందల' : 'వందలు'}');
    }
  }
  if (rem > 0) parts.add(_teUnder100(rem));
  return parts.join(' ');
}

const _knUnits = [
  'ಸೊನ್ನೆ', 'ಒಂದು', 'ಎರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ಐದು', 'ಆರು', 'ಏಳು', 'ಎಂಟು', 'ಒಂಬತ್ತು',
];
const _knTeens = [
  'ಹತ್ತು', 'ಹನ್ನೊಂದು', 'ಹನ್ನೆರಡು', 'ಹದಿಮೂರು', 'ಹದಿನಾಲ್ಕು', 'ಹದಿನೈದು', 'ಹದಿನಾರು', 'ಹದಿನೇಳು', 'ಹದಿನೆಂಟು', 'ಹತ್ತೊಂಬತ್ತು',
];
const _knTensExact = [
  '', '', 'ಇಪ್ಪತ್ತು', 'ಮೂವತ್ತು', 'ನಲವತ್ತು', 'ಐವತ್ತು', 'ಅರವತ್ತು', 'ಎಪ್ಪತ್ತು', 'ಎಂಬತ್ತು', 'ತೊಂಬತ್ತು',
];
const _knTensCont = [
  '', '', 'ಇಪ್ಪತ್ತ', 'ಮೂವತ್ತ', 'ನಲವತ್ತ', 'ಐವತ್ತ', 'ಅರವತ್ತ', 'ಎಪ್ಪತ್ತ', 'ಎಂಬತ್ತ', 'ತೊಂಬತ್ತ',
];
const _knHundredsExact = [
  '', 'ನೂರು', 'ಇನ್ನೂರು', 'ಮುನ್ನೂರು', 'ನಾಲ್ಕು ನೂರು', 'ಐನೂರು', 'ಆರು ನೂರು', 'ಏಳು ನೂರು', 'ಎಂಟು ನೂರು', 'ಒಂಬೈನೂರು',
];
const _knHundredsCont = [
  '', 'ನೂರಾ', 'ಇನ್ನೂರ', 'ಮುನ್ನೂರ', 'ನಾಲ್ಕು ನೂರ', 'ಐನೂರ', 'ಆರು ನೂರ', 'ಏಳು ನೂರ', 'ಎಂಟು ನೂರ', 'ಒಂಬೈನೂರ',
];

String _knUnder100(int n) {
  if (n < 10) return _knUnits[n];
  if (n < 20) return _knTeens[n - 10];
  final t = n ~/ 10;
  final u = n % 10;
  return u == 0 ? _knTensExact[t] : '${_knTensCont[t]} ${_knUnits[u]}';
}

String _formatKannada(int n) {
  if (n == 0) return _knUnits[0];
  final parts = <String>[];
  var rem = n;
  final crores = rem ~/ 10000000;
  if (crores > 0) {
    rem %= 10000000;
    final prefix = crores < 100 ? _knUnder100(crores) : _formatKannada(crores);
    parts.add('$prefix ${rem > 0 ? 'ಕೋಟಿಯ' : 'ಕೋಟಿ'}');
  }
  final lakhs = rem ~/ 100000;
  if (lakhs > 0) {
    rem %= 100000;
    parts.add('${_knUnder100(lakhs)} ${rem > 0 ? 'ಲಕ್ಷದ' : 'ಲಕ್ಷ'}');
  }
  final thousands = rem ~/ 1000;
  if (thousands > 0) {
    rem %= 1000;
    parts.add('${_knUnder100(thousands)} ${rem > 0 ? 'ಸಾವಿರದ' : 'ಸಾವಿರ'}');
  }
  final hundreds = rem ~/ 100;
  if (hundreds > 0) {
    rem %= 100;
    parts.add(rem > 0 ? _knHundredsCont[hundreds] : _knHundredsExact[hundreds]);
  }
  if (rem > 0) parts.add(_knUnder100(rem));
  return parts.join(' ');
}
