'use client';

import React, { useState } from 'react';
import {
  activateChitGroup,
  autoAssignChitTicketNumbers,
  updateChitGroup,
} from '@/app/(dashboard)/[module]/chits/actions';

type LocaleKey = 'en' | 'ta' | 'hi' | 'te' | 'kn' | 'ml';

type GuideCopy = {
  title: string;
  subtitle: string;
  whatHappened: string;
  step1Title: string;
  step1Desc: string;
  step2Title: string;
  step2Desc: string;
  step3Title: string;
  step3Desc: string;
  clickToFix: string;
  fixRegBtn: string;
  saveAndActivate: string;
  saving: string;
  autoAssignTickets: string;
  goToMembers: string;
  close: string;
  regNumber: string;
  regDate: string;
  registrarOffice: string;
  bylawNo: string;
  commencementCert: string;
  approvedBank: string;
  foremanName: string;
};

const GUIDE_I18N: Record<LocaleKey, GuideCopy> = {
  en: {
    title: 'Initial Setup & Activation Guide',
    subtitle: 'Complete the missing items below to activate this chit group and open Period 1.',
    whatHappened: 'Why activation stopped:',
    step1Title: 'Step 1 — Statutory & Registration Details',
    step1Desc: 'Registered chit groups (Act 1982) require registration number, registration date, registrar office, by-law number, commencement certificate, approved bank name, and foreman name.',
    step2Title: 'Step 2 — Enroll Members & Assign Ticket Numbers',
    step2Desc: 'Every slot must have an enrolled member with a unique ticket number (or share-balanced fractions totaling 1.00).',
    step3Title: 'Step 3 — Agreements & Commission Limits',
    step3Desc: 'All member agreements must be signed/verified and foreman commission % must stay within the configured statutory cap.',
    clickToFix: 'Click to fix now →',
    fixRegBtn: 'Edit Registration & Bank Details',
    saveAndActivate: 'Save Details & Activate Group',
    saving: 'Saving & Activating...',
    autoAssignTickets: 'Auto-Assign Ticket Numbers',
    goToMembers: 'Open Members Tab',
    close: 'Close',
    regNumber: 'Registration Number *',
    regDate: 'Registration Date *',
    registrarOffice: 'Registrar Office *',
    bylawNo: 'By-Law Number *',
    commencementCert: 'Commencement Certificate *',
    approvedBank: 'Approved Bank Name *',
    foremanName: 'Foreman Name *',
  },
  ta: {
    title: 'தொடக்க அமைப்பு & செயல்பாட்டு வழிகாட்டி',
    subtitle: 'இந்த சீட்டுக் குழுவை செயல்படுத்த கீழே உள்ள விடுபட்ட விவரங்களை பூர்த்தி செய்யவும்.',
    whatHappened: 'செயல்பாடு நிறுத்தப்பட்ட காரணம்:',
    step1Title: 'படி 1 — பதிவு & சட்டப்பூர்வ விவரங்கள்',
    step1Desc: 'பதிவு செய்யப்பட்ட சீட்டுக்கு பதிவு எண், பதிவு தேதி, பதிவாளர் அலுவலகம், துணை விதி எண், தொடக்கச் சான்றிதழ், அங்கீகரிக்கப்பட்ட வங்கி மற்றும் ஃபோர்மேன் பெயர் அவசியம்.',
    step2Title: 'படி 2 — உறுப்பினர்கள் & சீட்டு எண்கள்',
    step2Desc: 'அனைத்து இடங்களிலும் உறுப்பினர்கள் சேர்க்கப்பட்டு தனிப்பட்ட சீட்டு எண்கள் வழங்கப்பட வேண்டும்.',
    step3Title: 'படி 3 — ஒப்பந்தங்கள் & கமிஷன் வரம்பு',
    step3Desc: 'உறுப்பினர் ஒப்பந்தங்கள் கையொப்பமிடப்பட்டு கமிஷன் வரம்புக்குள் இருக்க வேண்டும்.',
    clickToFix: 'இங்கே சரிசெய்யவும் →',
    fixRegBtn: 'பதிவு & வங்கி விவரங்களைத் திருத்து',
    saveAndActivate: 'சேமித்து குழுவை செயல்படுத்து',
    saving: 'சேமிக்கிறது...',
    autoAssignTickets: 'சீட்டு எண்களை தானாக ஒதுக்கு',
    goToMembers: 'உறுப்பினர்கள் தாவலைத் திற',
    close: 'மூடு',
    regNumber: 'பதிவு எண் *',
    regDate: 'பதிவு தேதி *',
    registrarOffice: 'பதிவாளர் அலுவலகம் *',
    bylawNo: 'துணை விதி எண் *',
    commencementCert: 'தொடக்கச் சான்றிதழ் *',
    approvedBank: 'அங்கீகரிக்கப்பட்ட வங்கி பெயர் *',
    foremanName: 'ஃபோர்மேன் பெயர் *',
  },
  hi: {
    title: 'प्रारंभिक सेटअप और सक्रियण मार्गदर्शिका',
    subtitle: 'इस चिट समूह को सक्रिय करने के लिए नीचे दिए गए अधूरे विवरण पूरे करें।',
    whatHappened: 'सक्रियण क्यों रुका:',
    step1Title: 'चरण 1 — पंजीकरण और वैधानिक विवरण',
    step1Desc: 'पंजीकृत चिट के लिए पंजीकरण संख्या, पंजीकरण तिथि, रजिस्ट्रार कार्यालय, उप-नियम संख्या, प्रारंभ प्रमाणपत्र, स्वीकृत बैंक का नाम और फोरमैन का नाम आवश्यक है।',
    step2Title: 'चरण 2 — सदस्य जोड़ें और टिकट संख्या दें',
    step2Desc: 'सभी स्लॉट में सदस्य जुड़े होने चाहिए और प्रत्येक को टिकट संख्या मिलनी चाहिए।',
    step3Title: 'चरण 3 — अनुबंध और कमीशन सीमा',
    step3Desc: 'सभी सदस्य अनुबंध सत्यापित होने चाहिए और कमीशन सीमा के भीतर होना चाहिए।',
    clickToFix: 'यहाँ ठीक करें →',
    fixRegBtn: 'पंजीकरण और बैंक विवरण भरें',
    saveAndActivate: 'विवरण सहेजें और सक्रिय करें',
    saving: 'सहेजा जा रहा है...',
    autoAssignTickets: 'टिकट संख्या स्वचालित रूप से दें',
    goToMembers: 'सदस्य टैब खोलें',
    close: 'बंद करें',
    regNumber: 'पंजीकरण संख्या *',
    regDate: 'पंजीकरण तिथि *',
    registrarOffice: 'रजिस्ट्रार कार्यालय *',
    bylawNo: 'उप-नियम संख्या *',
    commencementCert: 'प्रारंभ प्रमाणपत्र *',
    approvedBank: 'स्वीकृत बैंक का नाम *',
    foremanName: 'फोरमैन का नाम *',
  },
  te: {
    title: 'ప్రారంభ సెటప్ & యాక్టివేషన్ గైడ్',
    subtitle: 'ఈ చిట్ గ్రూప్‌ను యాక్టివేట్ చేయడానికి క్రింద ఉన్న వివరాలను పూర్తి చేయండి.',
    whatHappened: 'యాక్టివేషన్ ఎందుకు ఆగింది:',
    step1Title: 'దశ 1 — రిజిస్ట్రేషన్ & చట్టపరమైన వివరాలు',
    step1Desc: 'నమోదిత చిట్ కోసం రిజిస్ట్రేషన్ నంబర్, తేదీ, రిజిస్ట్రార్ కార్యాలయం, బై-లా నంబర్, ప్రారంభ సర్టిఫికెట్, బ్యాంకు పేరు మరియు ఫోర్‌మాన్ పేరు అవసరం.',
    step2Title: 'దశ 2 — సభ్యులు & టికెట్ నంబర్లు',
    step2Desc: 'అన్ని స్లాట్‌లలో సభ్యులు చేరి, టికెట్ నంబర్లు కేటాయించబడాలి.',
    step3Title: 'దశ 3 — ఒప్పందాలు & కమీషన్ పరిమితి',
    step3Desc: 'సభ్యుల ఒప్పందాలు సంతకం చేయబడి, కమీషన్ పరిమితిలో ఉండాలి.',
    clickToFix: 'ఇక్కడ సరిచేయండి →',
    fixRegBtn: 'రిజిస్ట్రేషన్ & బ్యాంకు వివరాలు నమోదు చేయండి',
    saveAndActivate: 'సేవ్ చేసి యాక్టివేట్ చేయండి',
    saving: 'సేవ్ అవుతోంది...',
    autoAssignTickets: 'టికెట్ నంబర్లను ఆటోమేటిక్‌గా ఇవ్వండి',
    goToMembers: 'సభ్యుల ట్యాబ్ తెరవండి',
    close: 'మూసివేయండి',
    regNumber: 'రిజిస్ట్రేషన్ నంబర్ *',
    regDate: 'రిజిస్ట్రేషన్ తేదీ *',
    registrarOffice: 'రిజిస్ట్రార్ కార్యాలయం *',
    bylawNo: 'బై-లా నంబర్ *',
    commencementCert: 'ప్రారంభ సర్టిఫికెట్ *',
    approvedBank: 'ఆమోదించబడిన బ్యాంకు పేరు *',
    foremanName: 'ఫోర్‌మాన్ పేరు *',
  },
  kn: {
    title: 'ಆರಂಭಿಕ ಸೆಟಪ್ ಮತ್ತು ಸಕ್ರಿಯಗೊಳಿಸುವ ಮಾರ್ಗದರ್ಶಿ',
    subtitle: 'ಈ ಚಿಟ್ ಗುಂಪನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲು ಕೆಳಗಿನ ಬಾಕಿ ವಿವರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.',
    whatHappened: 'ಸಕ್ರಿಯಗೊಳಿಸುವಿಕೆ ಏಕೆ ನಿಂತಿದೆ:',
    step1Title: 'ಹಂತ 1 — ನೋಂದಣಿ ಮತ್ತು ಶಾಸನಬದ್ಧ ವಿವರಗಳು',
    step1Desc: 'ನೋಂದಾಯಿತ ಚಿಟ್‌ಗೆ ನೋಂದಣಿ ಸಂಖ್ಯೆ, ದಿನಾಂಕ, ರಿಜಿಸ್ಟ್ರಾರ್ ಕಚೇರಿ, ಬೈ-ಲಾ ಸಂಖ್ಯೆ, ಪ್ರಾರಂಭ ಪ್ರಮಾಣಪತ್ರ, ಬ್ಯಾಂಕ್ ಹೆಸರು ಮತ್ತು ಫೋರ್‌ಮ್ಯಾನ್ ಹೆಸರು ಅಗತ್ಯವಿದೆ.',
    step2Title: 'ಹಂತ 2 — ಸದಸ್ಯರು ಮತ್ತು ಟಿಕೆಟ್ ಸಂಖ್ಯೆಗಳು',
    step2Desc: 'ಎಲ್ಲಾ ಸ್ಥಾನಗಳಲ್ಲಿ ಸದಸ್ಯರು ಸೇರಿರಬೇಕು ಮತ್ತು ಟಿಕೆಟ್ ಸಂಖ್ಯೆಗಳನ್ನು ನೀಡಬೇಕು.',
    step3Title: 'ಹಂತ 3 — ಒಪ್ಪಂದಗಳು ಮತ್ತು ಕಮಿಷನ್ ಮಿತಿ',
    step3Desc: 'ಸದಸ್ಯರ ಒಪ್ಪಂದಗಳು ಸಹಿ ಆಗಿರಬೇಕು ಮತ್ತು ಕಮಿಷನ್ ಮಿತಿಯೊಳಗಿರಬೇಕು.',
    clickToFix: 'ಇಲ್ಲಿ ಸರಿಪಡಿಸಿ →',
    fixRegBtn: 'ನೋಂದಣಿ ಮತ್ತು ಬ್ಯಾಂಕ್ ವಿವರಗಳನ್ನು ತಿದ್ದುಪಡಿ ಮಾಡಿ',
    saveAndActivate: 'ಉಳಿಸಿ ಮತ್ತು ಸಕ್ರಿಯಗೊಳಿಸಿ',
    saving: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...',
    autoAssignTickets: 'ಟಿಕೆಟ್ ಸಂಖ್ಯೆಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನೀಡಿ',
    goToMembers: 'ಸದಸ್ಯರ ಟ್ಯಾಬ್ ತೆರೆಯಿರಿ',
    close: 'ಮುಚ್ಚಿ',
    regNumber: 'ನೋಂದಣಿ ಸಂಖ್ಯೆ *',
    regDate: 'ನೋಂದಣಿ ದಿನಾಂಕ *',
    registrarOffice: 'ರಿಜಿಸ್ಟ್ರಾರ್ ಕಚೇರಿ *',
    bylawNo: 'ಬೈ-ಲಾ ಸಂಖ್ಯೆ *',
    commencementCert: 'ಪ್ರಾರಂಭ ಪ್ರಮಾಣಪತ್ರ *',
    approvedBank: 'ಅನುಮೋದಿತ ಬ್ಯಾಂಕ್ ಹೆಸರು *',
    foremanName: 'ಫೋರ್‌ಮ್ಯಾನ್ ಹೆಸರು *',
  },
  ml: {
    title: 'പ്രാരംഭ സജ്ജീകരണ & ആക്ടിവേഷൻ ഗൈഡ്',
    subtitle: 'ഈ ചിട്ടി ഗ്രൂപ്പ് ആക്ടിവേറ്റ് ചെയ്യാൻ താഴെയുള്ള വിവരങ്ങൾ പൂർത്തിയാക്കുക.',
    whatHappened: 'ആക്ടിവേഷൻ തടസ്സപ്പെട്ട കാരണം:',
    step1Title: 'ഘട്ടം 1 — രജിസ്ട്രേഷൻ & നിയമപരമായ വിവരങ്ങൾ',
    step1Desc: 'രജിസ്റ്റർ ചെയ്ത ചിട്ടിക്ക് രജിസ്ട്രേഷൻ നമ്പർ, തീയതി, രജിസ്ട്രാർ ഓഫീസ്, ബൈലോ നമ്പർ, കമൻസ്മെന്റ് സർട്ടിഫിക്കറ്റ്, ബാങ്ക് പേര്, ഫോർമാൻ പേര് എന്നിവ ആവശ്യമാണ്.',
    step2Title: 'ഘട്ടം 2 — അംഗങ്ങളും ടിക്കറ്റ് നമ്പറുകളും',
    step2Desc: 'എല്ലാ സ്ലോട്ടുകളിലും അംഗങ്ങളെ ചേർത്ത് ടിക്കറ്റ് നമ്പറുകൾ നൽകണം.',
    step3Title: 'ഘട്ടം 3 — കരാറുകളും കമ്മീഷൻ പരിധിയും',
    step3Desc: 'എല്ലാ അംഗ കരാറുകളും ഒപ്പിട്ടിരിക്കണം, കമ്മീഷൻ പരിധിക്കുള്ളിലായിരിക്കണം.',
    clickToFix: 'ഇവിടെ പരിഹരിക്കുക →',
    fixRegBtn: 'രജിസ്ട്രേഷൻ & ബാങ്ക് വിവരങ്ങൾ നൽകുക',
    saveAndActivate: 'സേവ് ചെയ്ത് ആക്ടിവേറ്റ് ചെയ്യുക',
    saving: 'സേവ് ചെയ്യുന്നു...',
    autoAssignTickets: 'ടിക്കറ്റ് നമ്പറുകൾ ഓട്ടോ-അസൈൻ ചെയ്യുക',
    goToMembers: 'അംഗങ്ങൾ ടാബ് തുറക്കുക',
    close: 'അടയ്ക്കുക',
    regNumber: 'രജിസ്ട്രേഷൻ നമ്പർ *',
    regDate: 'രജിസ്ട്രേഷൻ തീയതി *',
    registrarOffice: 'രജിസ്ട്രാർ ഓഫീസ് *',
    bylawNo: 'ബൈലോ നമ്പർ *',
    commencementCert: 'കമൻസ്മെന്റ് സർട്ടിഫിക്കറ്റ് *',
    approvedBank: 'അംഗീകൃത ബാങ്ക് പേര് *',
    foremanName: 'ഫോർമാൻ പേര് *',
  },
};

const STATUTORY_ITEM_PATTERNS = [
  'registration number',
  'registration date',
  'registrar office',
  'by-law number',
  'commencement certificate',
  'approved bank name',
  'foreman name',
];

export default function ChitActivationGuideModal({
  open,
  lang = 'en',
  group,
  errorText,
  onClose,
  onGoToMembers,
  onSuccess,
}: {
  open: boolean;
  lang?: string;
  group: any;
  errorText: string;
  onClose: () => void;
  onGoToMembers: () => void;
  onSuccess: () => void;
}) {
  const locale: LocaleKey = ['en', 'ta', 'hi', 'te', 'kn', 'ml'].includes(lang)
    ? (lang as LocaleKey)
    : 'en';
  const t = GUIDE_I18N[locale];

  const [showRegForm, setShowRegForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  const [registrationNo, setRegistrationNo] = useState<string>(group.registrationNo || '');
  const [registrationDate, setRegistrationDate] = useState<string>(
    group.registrationDate ? String(group.registrationDate).slice(0, 10) : '',
  );
  const [registrarOffice, setRegistrarOffice] = useState<string>(group.registrarOffice || '');
  const [bylawNo, setBylawNo] = useState<string>(group.bylawNo || '');
  const [commencementCertificate, setCommencementCertificate] = useState<string>(
    group.commencementCertificate || '',
  );
  const [approvedBankName, setApprovedBankName] = useState<string>(group.approvedBankName || '');
  const [foremanName, setForemanName] = useState<string>(group.foremanName || '');

  if (!open) return null;

  const rawList = errorText.includes('Missing/invalid:')
    ? errorText.split('Missing/invalid:')[1].split(',').map((s) => s.trim()).filter(Boolean)
    : errorText
      ? [errorText]
      : [];

  const isStatutoryItem = (item: string) =>
    STATUTORY_ITEM_PATTERNS.some((p) => item.toLowerCase().includes(p));

  const isTicketItem = (item: string) => item.toLowerCase().includes('ticket');
  const isMemberOrAgreementItem = (item: string) =>
    item.toLowerCase().includes('member') || item.toLowerCase().includes('agreement');

  const handleSaveAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLocalError('');
    try {
      const fd = new FormData();
      fd.set('name', group.name);
      fd.set('registrationNo', registrationNo.trim());
      fd.set('registrationDate', registrationDate);
      fd.set('registrarOffice', registrarOffice.trim());
      fd.set('bylawNo', bylawNo.trim());
      fd.set('commencementCertificate', commencementCertificate.trim());
      fd.set('approvedBankName', approvedBankName.trim());
      fd.set('foremanName', foremanName.trim());
      await updateChitGroup(group.id, fd);

      const res = await activateChitGroup(group.id);
      if (!res.ok) {
        setLocalError(res.error || 'Activation still needs remaining items');
      } else {
        onSuccess();
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Failed to save details');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoAssign = async () => {
    setBusy(true);
    setLocalError('');
    try {
      await autoAssignChitTicketNumbers(group.id);
      onSuccess();
    } catch (err: any) {
      setLocalError(err?.message || 'Ticket assignment failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chit-activation-guide-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        background: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--primary-tint)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <h3 id="chit-activation-guide-title" style={{ margin: 0, color: 'var(--text)', fontSize: '1.1rem' }}>
              {t.title}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {t.subtitle}
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            {t.close}
          </button>
        </div>

        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {(rawList.length > 0 || localError) && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                border: '1px solid var(--warning-border, var(--border))',
                background: 'var(--bg)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <strong style={{ fontSize: '0.88rem', color: 'var(--danger)' }}>
                {localError || t.whatHappened}
              </strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {rawList.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{
                      borderColor: 'var(--primary)',
                      color: 'var(--primary-dark)',
                      fontWeight: 600,
                    }}
                    onClick={() => {
                      if (isStatutoryItem(item)) setShowRegForm(true);
                      else if (isTicketItem(item)) void handleAutoAssign();
                      else if (isMemberOrAgreementItem(item)) {
                        onClose();
                        onGoToMembers();
                      }
                    }}
                  >
                    {item} · {t.clickToFix}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step-by-step guide */}
          <div style={{ display: 'grid', gap: '10px' }}>
            <div style={{ padding: '12px 14px', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.92rem', color: 'var(--text)' }}>{t.step1Title}</strong>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowRegForm((s) => !s)}>
                  {t.fixRegBtn}
                </button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{t.step1Desc}</p>
            </div>

            {showRegForm && (
              <form
                onSubmit={handleSaveAndActivate}
                style={{
                  padding: '14px',
                  border: '1px solid var(--primary-border, var(--border))',
                  borderRadius: '10px',
                  background: 'var(--bg)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '12px',
                }}
              >
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.regNumber}</label>
                  <input className="form-control" required value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.regDate}</label>
                  <input type="date" className="form-control" required value={registrationDate} onChange={(e) => setRegistrationDate(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.registrarOffice}</label>
                  <input className="form-control" required value={registrarOffice} onChange={(e) => setRegistrarOffice(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.bylawNo}</label>
                  <input className="form-control" required value={bylawNo} onChange={(e) => setBylawNo(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.commencementCert}</label>
                  <input className="form-control" required value={commencementCertificate} onChange={(e) => setCommencementCertificate(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.approvedBank}</label>
                  <input className="form-control" required value={approvedBankName} onChange={(e) => setApprovedBankName(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{t.foremanName}</label>
                  <input className="form-control" required value={foremanName} onChange={(e) => setForemanName(e.target.value)} />
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? t.saving : t.saveAndActivate}
                  </button>
                </div>
              </form>
            )}

            <div style={{ padding: '12px 14px', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.92rem', color: 'var(--text)' }}>{t.step2Title}</strong>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void handleAutoAssign()}>
                    {t.autoAssignTickets}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onGoToMembers();
                    }}
                  >
                    {t.goToMembers}
                  </button>
                </div>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{t.step2Desc}</p>
            </div>

            <div style={{ padding: '12px 14px', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <strong style={{ fontSize: '0.92rem', color: 'var(--text)' }}>{t.step3Title}</strong>
              <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{t.step3Desc}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
