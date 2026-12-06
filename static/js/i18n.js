// js/i18n.js — English / Tamil / Hindi. English = original page text (cached), so nothing is overwritten.
const I18N = {
  ta: {
    app_title: "CSSD கிருமி நீக்க மேலாண்மை அமைப்பு", nav_home: "முகப்பு (CSSD தகவல்)", nav_instruments: "கருவிகள்",
    nav_processes: "செயல்முறைகள்", nav_sterilization: "கிருமி நீக்கம் (மண்டலம் II)", nav_store: "கிருமியற்ற கிடங்கு & வழங்கல்",
    nav_staff: "பணியாளர் & அறிக்கைகள்", nav_admin: "நிர்வாகப் பலகை", scan_barcode: "கருவி பார்கோடை ஸ்கேன் செய்யவும் / தட்டச்சு செய்யவும் *",
    start_camera: "கேமராவில் ஸ்கேன்", stop_camera: "கேமராவை நிறுத்து", login: "உள்நுழை", logout: "வெளியேறு",
    login_title: "பணியாளர் & நிர்வாகி உள்நுழைவு", email: "மின்னஞ்சல் முகவரி", password: "கடவுச்சொல்", sign_in: "உள்நுழைக",
    title_home: "மையக் கிருமி நீக்க சேவைகள் துறை (CSSD)", title_instruments: "கருவிகள் பதிவு & ஆயுட்கால கண்காணிப்பு",
    title_processes: "மறுசெயலாக்க பணிப்பாய்வு (நிலை 1–5)", title_steril: "நிலை 6: கிருமி நீக்கம் (மண்டலம் II)",
    title_store: "நிலை 7 & 8: கிருமியற்ற கிடங்கு & வழங்கல்", title_staff: "பணியாளர் வருகை, வேலை நேரம் & அறிக்கைகள்",
    title_admin: "நிர்வாகக் கட்டுப்பாட்டு மையம்", recent_activity: "சமீபத்திய செயல்பாடுகள்"
  },
  hi: {
    app_title: "CSSD स्टेराइल प्रबंधन प्रणाली", nav_home: "होम (CSSD जानकारी)", nav_instruments: "उपकरण",
    nav_processes: "प्रक्रियाएँ", nav_sterilization: "स्टेरिलाइज़ेशन (ज़ोन II)", nav_store: "स्टेराइल स्टोर और वितरण",
    nav_staff: "स्टाफ और रिपोर्ट", nav_admin: "एडमिन पैनल", scan_barcode: "उपकरण बारकोड स्कैन करें / टाइप करें *",
    start_camera: "कैमरे से स्कैन करें", stop_camera: "कैमरा बंद करें", login: "लॉगिन", logout: "लॉगआउट",
    login_title: "स्टाफ और एडमिन लॉगिन", email: "ईमेल पता", password: "पासवर्ड", sign_in: "साइन इन",
    title_home: "केंद्रीय स्टेराइल सेवा विभाग (CSSD)", title_instruments: "उपकरण पंजीकरण और जीवनकाल ट्रैकिंग",
    title_processes: "पुनःप्रसंस्करण कार्यप्रवाह (चरण 1–5)", title_steril: "चरण 6: स्टेरिलाइज़ेशन (ज़ोन II)",
    title_store: "चरण 7 और 8: स्टेराइल स्टोर और वितरण", title_staff: "स्टाफ उपस्थिति, कार्य घंटे और रिपोर्ट",
    title_admin: "एडमिन कंट्रोल सेंटर", recent_activity: "हाल की गतिविधि"
  }
};
function applyLanguage() {
    const lang = localStorage.getItem(KEYS.lang) || "en";
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(el => {
        if (el.dataset.i18nEn === undefined) el.dataset.i18nEn = el.textContent;     // cache original English
        const t = lang !== "en" && I18N[lang] && I18N[lang][el.dataset.i18n];
        el.textContent = t || el.dataset.i18nEn;
    });
    const sw = document.getElementById("lang-switcher"); if (sw) sw.value = lang;
}
function setLanguage(lang) { localStorage.setItem(KEYS.lang, lang); applyLanguage(); }
document.addEventListener("DOMContentLoaded", applyLanguage);     // FIX #1: applied on every page load
