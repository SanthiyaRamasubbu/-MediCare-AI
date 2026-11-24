import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import medimaxDoctor from "./assets/medimax-doctor.png";
import "./App.css";

// Flask API used by this React frontend.
const API = "http://localhost:5000/api";
const REMINDERS_API = "http://localhost:5001/api/reminders";
const REMINDERS_WS = "ws://localhost:5001/ws";

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }
  return data;
}

// Keep language codes consistent across dates, voice input/output and page metadata.
const LANGUAGE_LOCALES = { en: "en-IN", hi: "hi-IN", od: "or-IN", te: "te-IN" };
const LANGUAGE_HTML_CODES = { en: "en", hi: "hi", od: "or", te: "te" };
const supportedLanguages = ["en", "hi", "od", "te"];
function getLanguageLocale(language) {
  return LANGUAGE_LOCALES[language] || LANGUAGE_LOCALES.en;
}

// Format a conversation's last-updated time for the sidebar.
function formatHistoryTimestamp(value, language = "en") {
  if (!value) return "";
  const normalized = String(value).trim().replace(" ", "T");
  const includesTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);
  const date = new Date(includesTimezone ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) return "";
  const locale = getLanguageLocale(language);
  return date.toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const dashboardCopy = {
  en: {
    loading: "Checking your session…", apiOffline: "Cannot reach the backend. Make sure Flask is running on port 5000.",
    duplicate: "An account with this email already exists. Please log in.", badCredentials: "Incorrect email or password.",
    invalidEmail: "Enter a valid email address.", completeFields: "Please complete all required fields.",
    genericError: "Something went wrong. Please try again.", dashboardEyebrow: "YOUR PERSONAL HEALTH SPACE",
    dashboardIntro: "Your AI-Health Care Assistant patient portal is ready. Choose a section to get started.",
    documentsTitle: "My Documents", documentsText: "Keep prescriptions and medical documents organized.",
    remindersTitle: "Medicine Reminders", remindersText: "Your medication reminder tools will appear here.",
    assistanceTitle: "Healthcare Assistance", assistanceText: "Access healthcare support designed around your needs.",
    comingSoon: "Coming soon", signedInAs: "Signed in", logout: "Log out", notProvided: "Not provided", accountDetails: "Patient details",
  },
  hi: {
    loading: "आपका सत्र जाँचा जा रहा है…", apiOffline: "बैकएंड से संपर्क नहीं हो रहा। जाँचें कि Flask पोर्ट 5000 पर चल रहा है।",
    duplicate: "इस ईमेल से खाता पहले से मौजूद है। कृपया लॉगिन करें।", badCredentials: "ईमेल या पासवर्ड सही नहीं है।",
    invalidEmail: "मान्य ईमेल पता दर्ज करें।", completeFields: "कृपया सभी आवश्यक फ़ील्ड भरें।",
    genericError: "कुछ गड़बड़ हुई। कृपया फिर कोशिश करें।", dashboardEyebrow: "आपका व्यक्तिगत स्वास्थ्य स्थान",
    dashboardIntro: "आपका AI-Health Care Assistant मरीज़ पोर्टल तैयार है। शुरू करने के लिए एक अनुभाग चुनें।",
    documentsTitle: "मेरे दस्तावेज़", documentsText: "अपने नुस्खे और चिकित्सा दस्तावेज़ व्यवस्थित रखें।",
    remindersTitle: "दवा रिमाइंडर", remindersText: "दवा रिमाइंडर की सुविधाएँ यहाँ दिखाई देंगी।",
    assistanceTitle: "स्वास्थ्य सहायता", assistanceText: "अपनी ज़रूरतों के अनुसार स्वास्थ्य सहायता पाएँ।",
    comingSoon: "जल्द आ रहा है", signedInAs: "लॉगिन है", logout: "लॉग आउट", notProvided: "नहीं दिया गया", accountDetails: "मरीज़ का विवरण",
  },
  od: {
    loading: "ଆପଣଙ୍କ ସେସନ୍ ଯାଞ୍ଚ ହେଉଛି…", apiOffline: "ବ୍ୟାକଏଣ୍ଡ ସହ ଯୋଗାଯୋଗ ହେଉନାହିଁ। Flask ପୋର୍ଟ 5000 ରେ ଚାଲୁଛି କି ଦେଖନ୍ତୁ।",
    duplicate: "ଏହି ଇମେଲ୍‌ରେ ଖାତା ପୂର୍ବରୁ ଅଛି। ଦୟାକରି ଲଗଇନ୍ କରନ୍ତୁ।", badCredentials: "ଇମେଲ୍ କିମ୍ବା ପାସୱାର୍ଡ ଭୁଲ୍।",
    invalidEmail: "ଠିକ୍ ଇମେଲ୍ ଠିକଣା ଦିଅନ୍ତୁ।", completeFields: "ଦୟାକରି ସମସ୍ତ ଆବଶ୍ୟକ ଘର ପୂରଣ କରନ୍ତୁ।",
    genericError: "କିଛି ତ୍ରୁଟି ହେଲା। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।", dashboardEyebrow: "ଆପଣଙ୍କ ବ୍ୟକ୍ତିଗତ ସ୍ୱାସ୍ଥ୍ୟ ସ୍ଥାନ",
    dashboardIntro: "ଆପଣଙ୍କ AI-Health Care Assistant ରୋଗୀ ପୋର୍ଟାଲ୍ ପ୍ରସ୍ତୁତ। ଆରମ୍ଭ କରିବାକୁ ଏକ ବିଭାଗ ବାଛନ୍ତୁ।",
    documentsTitle: "ମୋର ଡକ୍ୟୁମେଣ୍ଟ", documentsText: "ପ୍ରେସକ୍ରିପ୍ସନ୍ ଏବଂ ଚିକିତ୍ସା ଡକ୍ୟୁମେଣ୍ଟ ଗୁଡ଼ିକୁ ସଜାଇ ରଖନ୍ତୁ।",
    remindersTitle: "ଔଷଧ ରିମାଇଣ୍ଡର", remindersText: "ଔଷଧ ରିମାଇଣ୍ଡର ସୁବିଧା ଏଠାରେ ଦେଖାଯିବ।",
    assistanceTitle: "ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା", assistanceText: "ଆପଣଙ୍କ ଆବଶ୍ୟକତା ଅନୁଯାୟୀ ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା ପାଆନ୍ତୁ।",
    comingSoon: "ଶୀଘ୍ର ଆସୁଛି", signedInAs: "ଲଗଇନ୍ ଅଛି", logout: "ଲଗଆଉଟ୍", notProvided: "ଦିଆଯାଇନାହିଁ", accountDetails: "ରୋଗୀଙ୍କ ବିବରଣୀ",
  },
};

dashboardCopy.te = {
  loading: "మీ సెషన్‌ను తనిఖీ చేస్తున్నాం…", apiOffline: "బ్యాకెండ్‌ను చేరుకోలేకపోయాం. Flask పోర్ట్ 5000పై నడుస్తుందో చూడండి.",
  duplicate: "ఈ ఇమెయిల్‌తో ఖాతా ఇప్పటికే ఉంది. దయచేసి లాగిన్ అవ్వండి.", badCredentials: "ఇమెయిల్ లేదా పాస్‌వర్డ్ తప్పు.",
  invalidEmail: "సరైన ఇమెయిల్ చిరునామా ఇవ్వండి.", completeFields: "అవసరమైన అన్ని వివరాలను పూరించండి.",
  genericError: "ఏదో తప్పు జరిగింది. మళ్లీ ప్రయత్నించండి.", dashboardEyebrow: "మీ వ్యక్తిగత ఆరోగ్య విభాగం",
  dashboardIntro: "మీ AI-Health Care Assistant రోగి పోర్టల్ సిద్ధంగా ఉంది. ప్రారంభించడానికి ఒక విభాగాన్ని ఎంచుకోండి.",
  documentsTitle: "నా పత్రాలు", documentsText: "ప్రిస్క్రిప్షన్లు మరియు వైద్య పత్రాలను క్రమబద్ధంగా ఉంచండి.",
  remindersTitle: "మందుల రిమైండర్లు", remindersText: "మీ మందుల రిమైండర్ సాధనాలు ఇక్కడ కనిపిస్తాయి.",
  assistanceTitle: "ఆరోగ్య సహాయం", assistanceText: "మీ అవసరాలకు అనుగుణంగా ఆరోగ్య సహాయం పొందండి.",
  comingSoon: "త్వరలో వస్తుంది", signedInAs: "లాగిన్ అయ్యారు", logout: "లాగ్ అవుట్", notProvided: "ఇవ్వలేదు", accountDetails: "రోగి వివరాలు",
};

const content = {
  en: {
    language: "Language", brandTag: "MULTILINGUAL HEALTH SUPPORT",
    about: "About", services: "Benefits", patientPortal: "Patient Portal", contact: "Contact",
    eyebrow: "PATIENT-FIRST HEALTHCARE", heroTitle: "A healthier life,", heroAccent: "one clear step at a time.",
    heroText: "We're here to guide you every step of the way to better health.",
    secureTitle: "Secure", secureText: "Your data is 100% protected", accessTitle: "24/7 Access", accessText: "Healthcare at your fingertips", trustedTitle: "Trusted Care", trustedText: "Connected with top specialists",
    loginTitle: "Welcome Back!", loginText: "Please login to continue", signupSuccess: "Your account was created successfully. Please log in to continue.", signupText: "Join us for a healthier tomorrow.", email: "Email Address", emailPlaceholder: "Enter your email address", password: "Password", passwordPlaceholder: "Enter your password", forgot: "Forgot Password?", login: "Login", or: "Or continue with", noAccount: "Don't have an account?", signUp: "Sign Up", haveAccount: "Already have an account?", firstName: "First Name", lastName: "Last Name", gender: "Gender", chooseGender: "Choose gender", male: "Male", female: "Female", other: "Other", condition: "Medical Condition", conditionPlaceholder: "e.g. Asthma, diabetes (optional)", confirmPassword: "Confirm Password", createAccount: "Create Account", mismatch: "The passwords do not match. Please try again.", loginDemo: "", signupDemo: "", forgotDemo: "Password recovery will be added when the backend is connected.", socialDemo: "Social sign-in will be connected in a later step.", scroll: "Scroll to explore", bottom: "Care that feels clearer, calmer, and closer to home.", passwordShow: "Show password", passwordHide: "Hide password", passwordMinimum: "Use at least 8 characters.", passwordPolicy: "For a stronger password, include all of the following:", ruleLength: "At least 8 characters", ruleUpper: "An uppercase letter (A–Z)", ruleLower: "A lowercase letter (a–z)", ruleNumber: "A number (0–9)", ruleSymbol: "A special character (e.g. !@#$%)", weakPassword: "Use at least 8 characters with uppercase and lowercase letters, a number, and a special character.", passwordTooShort: "Your password must contain at least 8 characters."
  },
  hi: {
    language: "भाषा", brandTag: "बहुभाषी स्वास्थ्य सहायता",
    about: "परिचय", services: "लाभ", patientPortal: "रोगी पोर्टल", contact: "संपर्क",
    eyebrow: "मरीज़-केंद्रित स्वास्थ्य सेवा", heroTitle: "एक स्वस्थ जीवन,", heroAccent: "हर बार एक आसान कदम।",
    heroText: "बेहतर स्वास्थ्य की ओर हर कदम पर हम आपका साथ देने के लिए यहाँ हैं।",
    secureTitle: "सुरक्षित", secureText: "आपका डेटा 100% सुरक्षित है", accessTitle: "24/7 उपलब्ध", accessText: "स्वास्थ्य सेवा आपकी पहुँच में", trustedTitle: "विश्वसनीय देखभाल", trustedText: "बेहतरीन विशेषज्ञों से जुड़ें",
    loginTitle: "वापसी पर स्वागत है!", loginText: "जारी रखने के लिए लॉगिन करें", signupSuccess: "आपका खाता सफलतापूर्वक बन गया है। जारी रखने के लिए लॉगिन करें।", signupText: "बेहतर स्वास्थ्य की शुरुआत आज से करें।", email: "ईमेल पता", emailPlaceholder: "अपना ईमेल पता दर्ज करें", password: "पासवर्ड", passwordPlaceholder: "अपना पासवर्ड दर्ज करें", forgot: "पासवर्ड भूल गए?", login: "लॉगिन", or: "या इसके साथ जारी रखें", noAccount: "खाता नहीं है?", signUp: "साइन अप", haveAccount: "पहले से खाता है?", firstName: "पहला नाम", lastName: "अंतिम नाम", gender: "लिंग", chooseGender: "लिंग चुनें", male: "पुरुष", female: "महिला", other: "अन्य", condition: "स्वास्थ्य समस्या", conditionPlaceholder: "जैसे अस्थमा, मधुमेह (वैकल्पिक)", confirmPassword: "पासवर्ड की पुष्टि करें", createAccount: "खाता बनाएँ", mismatch: "दोनों पासवर्ड मेल नहीं खाते। फिर कोशिश करें।", loginDemo: "लॉगिन इंटरफ़ेस तैयार है। अगले चरण में बैकएंड जोड़ा जाएगा।", signupDemo: "विवरण तैयार हैं। अगले चरण में पंजीकरण बैकएंड से जुड़ेगा।", forgotDemo: "बैकएंड जुड़ने पर पासवर्ड रिकवरी जोड़ी जाएगी।", socialDemo: "सोशल लॉगिन बाद के चरण में जोड़ा जाएगा।", scroll: "आगे देखने के लिए स्क्रॉल करें", bottom: "स्वास्थ्य देखभाल अब अधिक सरल और सहज।", passwordShow: "पासवर्ड दिखाएँ", passwordHide: "पासवर्ड छिपाएँ", passwordMinimum: "कम से कम 8 अक्षरों का पासवर्ड रखें।", passwordPolicy: "मज़बूत पासवर्ड के लिए ये सभी शर्तें पूरी करें:", ruleLength: "कम से कम 8 अक्षर", ruleUpper: "एक बड़ा अंग्रेज़ी अक्षर (A–Z)", ruleLower: "एक छोटा अंग्रेज़ी अक्षर (a–z)", ruleNumber: "एक अंक (0–9)", ruleSymbol: "एक विशेष चिह्न (जैसे !@#$%)", weakPassword: "कम से कम 8 अक्षर, एक बड़ा और एक छोटा अक्षर, एक अंक और एक विशेष चिह्न इस्तेमाल करें।", passwordTooShort: "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।"
  },
  od: {
    language: "ଭାଷା", brandTag: "ବହୁଭାଷୀ ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା",
    about: "ଆମ ବିଷୟରେ", services: "ସୁବିଧା", patientPortal: "ରୋଗୀ ପୋର୍ଟାଲ୍", contact: "ଯୋଗାଯୋଗ",
    eyebrow: "ରୋଗୀ-କେନ୍ଦ୍ରିତ ସ୍ୱାସ୍ଥ୍ୟ ସେବା", heroTitle: "ଏକ ସୁସ୍ଥ ଜୀବନ,", heroAccent: "ପ୍ରତି ପଦକ୍ଷେପରେ ସ୍ପଷ୍ଟତା।",
    heroText: "ଉତ୍ତମ ସ୍ୱାସ୍ଥ୍ୟ ପାଇଁ ପ୍ରତ୍ୟେକ ପଦକ୍ଷେପରେ ଆମେ ଆପଣଙ୍କ ସହ ଅଛୁ।",
    secureTitle: "ସୁରକ୍ଷିତ", secureText: "ଆପଣଙ୍କ ତଥ୍ୟ 100% ସୁରକ୍ଷିତ", accessTitle: "24/7 ସୁବିଧା", accessText: "ସ୍ୱାସ୍ଥ୍ୟ ସେବା ଆପଣଙ୍କ ହାତପାଆନ୍ତାରେ", trustedTitle: "ବିଶ୍ୱସନୀୟ ଯତ୍ନ", trustedText: "ଉତ୍ତମ ବିଶେଷଜ୍ଞଙ୍କ ସହ ଯୋଗାଯୋଗ",
    loginTitle: "ପୁଣିଥରେ ସ୍ୱାଗତ!", loginText: "ଜାରି ରଖିବାକୁ ଲଗଇନ୍ କରନ୍ତୁ", signupSuccess: "ଆପଣଙ୍କ ଖାତା ସଫଳତାର ସହ ସୃଷ୍ଟି ହୋଇଛି। ଜାରି ରଖିବାକୁ ଲଗଇନ୍ କରନ୍ତୁ।", signupText: "ଉତ୍ତମ ସ୍ୱାସ୍ଥ୍ୟ ପାଇଁ ଆଜିଠାରୁ ଆରମ୍ଭ କରନ୍ତୁ।", email: "ଇମେଲ୍ ଠିକଣା", emailPlaceholder: "ଆପଣଙ୍କ ଇମେଲ୍ ଠିକଣା ଲେଖନ୍ତୁ", password: "ପାସୱାର୍ଡ", passwordPlaceholder: "ଆପଣଙ୍କ ପାସୱାର୍ଡ ଲେଖନ୍ତୁ", forgot: "ପାସୱାର୍ଡ ଭୁଲିଗଲେ?", login: "ଲଗଇନ୍", or: "କିମ୍ବା ଏହା ସହିତ ଜାରି ରଖନ୍ତୁ", noAccount: "ଖାତା ନାହିଁ କି?", signUp: "ସାଇନ୍ ଅପ୍", haveAccount: "ପୂର୍ବରୁ ଖାତା ଅଛି କି?", firstName: "ପ୍ରଥମ ନାମ", lastName: "ଶେଷ ନାମ", gender: "ଲିଙ୍ଗ", chooseGender: "ଲିଙ୍ଗ ବାଛନ୍ତୁ", male: "ପୁରୁଷ", female: "ମହିଳା", other: "ଅନ୍ୟ", condition: "ସ୍ୱାସ୍ଥ୍ୟ ସମସ୍ୟା", conditionPlaceholder: "ଯଥା ଆଜ୍‌ମା, ମଧୁମେହ (ଇଚ୍ଛାଧୀନ)", confirmPassword: "ପାସୱାର୍ଡ ନିଶ୍ଚିତ କରନ୍ତୁ", createAccount: "ଖାତା ଖୋଲନ୍ତୁ", mismatch: "ଦୁଇଟି ପାସୱାର୍ଡ ମେଳ ଖାଉନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।", loginDemo: "ଲଗଇନ୍ ପୃଷ୍ଠା ପ୍ରସ୍ତୁତ। ପରବର୍ତ୍ତୀ ପର୍ଯ୍ୟାୟରେ ବ୍ୟାକେଣ୍ଡ ଯୋଡ଼ାଯିବ।", signupDemo: "ବିବରଣୀ ପ୍ରସ୍ତୁତ। ପରବର୍ତ୍ତୀ ପର୍ଯ୍ୟାୟରେ ପଞ୍ଜୀକରଣ ବ୍ୟାକେଣ୍ଡ ସହ ଯୋଡ଼ାଯିବ।", forgotDemo: "ବ୍ୟାକେଣ୍ଡ ଯୋଡ଼ିବା ପରେ ପାସୱାର୍ଡ ପୁନରୁଦ୍ଧାର ଯୋଡ଼ାଯିବ।", socialDemo: "ସୋସିଆଲ୍ ଲଗଇନ୍ ପରବର୍ତ୍ତୀ ପର୍ଯ୍ୟାୟରେ ଯୋଡ଼ାଯିବ।", scroll: "ଅଧିକ ଦେଖିବାକୁ ସ୍କ୍ରୋଲ୍ କରନ୍ତୁ", bottom: "ସ୍ୱାସ୍ଥ୍ୟ ସେବାକୁ ଅଧିକ ସହଜ କରିବା।", passwordShow: "ପାସୱାର୍ଡ ଦେଖାନ୍ତୁ", passwordHide: "ପାସୱାର୍ଡ ଲୁଚାନ୍ତୁ", passwordMinimum: "ଅତି କମରେ ୮ଟି ଅକ୍ଷର ଥିବା ପାସୱାର୍ଡ ଦିଅନ୍ତୁ।", passwordPolicy: "ଅଧିକ ସୁରକ୍ଷିତ ପାସୱାର୍ଡ ପାଇଁ ଏହି ସବୁ ନିୟମ ପୂରଣ କରନ୍ତୁ:", ruleLength: "ଅତି କମରେ ୮ଟି ଅକ୍ଷର", ruleUpper: "ଗୋଟିଏ ବଡ଼ ଇଂରାଜୀ ଅକ୍ଷର (A–Z)", ruleLower: "ଗୋଟିଏ ଛୋଟ ଇଂରାଜୀ ଅକ୍ଷର (a–z)", ruleNumber: "ଗୋଟିଏ ସଂଖ୍ୟା (0–9)", ruleSymbol: "ଗୋଟିଏ ବିଶେଷ ଚିହ୍ନ (ଯଥା !@#$%)", weakPassword: "ଅତି କମରେ ୮ଟି ଅକ୍ଷର, ବଡ଼ ଓ ଛୋଟ ଇଂରାଜୀ ଅକ୍ଷର, ଗୋଟିଏ ସଂଖ୍ୟା ଏବଂ ଗୋଟିଏ ବିଶେଷ ଚିହ୍ନ ବ୍ୟବହାର କରନ୍ତୁ।", passwordTooShort: "ପାସୱାର୍ଡରେ ଅତି କମରେ ୮ଟି ଅକ୍ଷର ଥିବା ଆବଶ୍ୟକ।"
  }
};

content.te = {
  ...content.en,
  language: "భాష", brandTag: "బహుభాషా ఆరోగ్య సహాయం", about: "గురించి", services: "ప్రయోజనాలు", patientPortal: "రోగి పోర్టల్", contact: "సంప్రదించండి",
  eyebrow: "రోగికి ప్రాధాన్యమిచ్చే ఆరోగ్య సేవ", heroTitle: "మరింత ఆరోగ్యకరమైన జీవితం,", heroAccent: "ప్రతి అడుగు సులభంగా.",
  heroText: "మెరుగైన ఆరోగ్యానికి ప్రతి అడుగులో మేము మీకు మార్గదర్శకత్వం ఇస్తాము.",
  secureTitle: "సురక్షితం", secureText: "మీ సమాచారం భద్రంగా ఉంచబడుతుంది", accessTitle: "24/7 అందుబాటు", accessText: "మీ చేతిలో ఆరోగ్య సహాయం", trustedTitle: "నమ్మకమైన సంరక్షణ", trustedText: "నిపుణుల సహాయం పొందండి",
  loginTitle: "మళ్లీ స్వాగతం!", loginText: "కొనసాగించడానికి లాగిన్ అవ్వండి", signupSuccess: "మీ ఖాతా విజయవంతంగా సృష్టించబడింది. కొనసాగించడానికి లాగిన్ అవ్వండి.", signupText: "మరింత ఆరోగ్యకరమైన రేపటికి మాతో చేరండి.",
  email: "ఇమెయిల్ చిరునామా", emailPlaceholder: "మీ ఇమెయిల్ చిరునామా నమోదు చేయండి", password: "పాస్‌వర్డ్", passwordPlaceholder: "మీ పాస్‌వర్డ్ నమోదు చేయండి", forgot: "పాస్‌వర్డ్ మర్చిపోయారా?", login: "లాగిన్", or: "లేదా దీనితో కొనసాగండి", noAccount: "ఖాతా లేదా?", signUp: "సైన్ అప్", haveAccount: "ఇప్పటికే ఖాతా ఉందా?",
  firstName: "మొదటి పేరు", lastName: "చివరి పేరు", gender: "లింగం", chooseGender: "లింగాన్ని ఎంచుకోండి", male: "పురుషుడు", female: "స్త్రీ", other: "ఇతర", condition: "ఆరోగ్య సమస్య", conditionPlaceholder: "ఉదా. ఆస్తమా, మధుమేహం (ఐచ్ఛికం)", confirmPassword: "పాస్‌వర్డ్‌ను నిర్ధారించండి", createAccount: "ఖాతా సృష్టించండి",
  mismatch: "రెండు పాస్‌వర్డ్‌లు సరిపోలలేదు. మళ్లీ ప్రయత్నించండి.", loginDemo: "", signupDemo: "", forgotDemo: "పాస్‌వర్డ్ పునరుద్ధరణ తర్వాతి దశలో జోడించబడుతుంది.", socialDemo: "సోషల్ లాగిన్ తర్వాతి దశలో జోడించబడుతుంది.", scroll: "మరింత చూడటానికి స్క్రోల్ చేయండి", bottom: "స్పష్టమైన, సులభమైన, మీకు దగ్గరైన ఆరోగ్య సంరక్షణ.",
  passwordShow: "పాస్‌వర్డ్ చూపించు", passwordHide: "పాస్‌వర్డ్ దాచు", passwordMinimum: "కనీసం 8 అక్షరాలు ఉపయోగించండి.", passwordPolicy: "బలమైన పాస్‌వర్డ్‌కు ఇవన్నీ ఉండాలి:", ruleLength: "కనీసం 8 అక్షరాలు", ruleUpper: "ఒక పెద్ద ఆంగ్ల అక్షరం (A–Z)", ruleLower: "ఒక చిన్న ఆంగ్ల అక్షరం (a–z)", ruleNumber: "ఒక సంఖ్య (0–9)", ruleSymbol: "ఒక ప్రత్యేక చిహ్నం (ఉదా. !@#$%)", weakPassword: "కనీసం 8 అక్షరాలు, పెద్ద అక్షరం, చిన్న అక్షరం, సంఖ్య, ప్రత్యేక చిహ్నం ఉపయోగించండి.", passwordTooShort: "పాస్‌వర్డ్‌లో కనీసం 8 అక్షరాలు ఉండాలి.",
};

const workspaceCopy = {
  en: {
    chat: "Chat", documents: "My documents", reminders: "Reminders", emergency: "Emergency", profile: "Profile",
    newChat: "New chat", search: "Search conversations", history: "Your conversations", signedIn: "Signed in", logout: "Log out",
    renameChat: "Rename", pinChat: "Pin", unpinChat: "Unpin", deleteChat: "Delete", renameChatPrompt: "Enter a new conversation name:", deleteChatConfirm: "Delete this conversation and its messages?", sidebarHide: "Close sidebar", sidebarShow: "Open sidebar", pinnedLabel: "Pinned",
    greeting: "How can I help you today?", subtitle: "Ask a question or continue a previous conversation.",
    placeholder: "Ask about your health or a document…", send: "Send message", empty: "No conversations yet", emptyHint: "Start a new chat to begin.",
    loadError: "Could not load chat history.", createError: "Could not create a new chat.", saveError: "Could not send the message.",
    loading: "Loading conversations…", loadingMessages: "Loading messages…", generating: "Preparing your answer…",
    you: "You", assistant: "AI assistant", prompt1: "What is this medicine used for?", prompt2: "Help me understand a lab report.",
    prompt3: "What questions should I ask my doctor?", prompt4: "Explain a health term simply.",
    storageNotice: "Powered by LangChain + GPT-4o. Your conversations are saved to your account.",
    explainSimply: "Explain simply", translate: "Translate", timetable: "Medicine timetable", precautions: "Precautions", summarize: "Summarize",
    upload: "Upload document", attach: "Attach to chat", download: "Download", delete: "Delete", noDocuments: "No documents uploaded yet.",
    docsSubtitle: "Your uploaded documents stay attached to your account.", documentsTypesHelp: "PDF, Word, text, PowerPoint, Excel and image files are supported (up to 10 MB each).", textReady: "Text extracted", imageDocument: "Image · GPT-4o vision", textMissing: "Text extraction unavailable",
    processingLabel: "Processing…", completedLabel: "Processed", partialLabel: "Text extracted · summary unavailable", failedLabel: "Processing failed", summaryLabel: "Summary", extractedTextLabel: "Extracted text", viewDetails: "View details", close: "Close", noSummary: "No summary is available yet.", documentProcessingTitle: "Document processing", documentProcessingBody: "Your file is being read in the background. We are extracting its text and preparing a summary.", documentReadyBody: "Processing is complete. The summary is available below.", documentFailedBody: "The document could not be fully processed.", stopAudio: "Stop listening", uploadInProgress: "Uploading · processing started…", askAbout: "Ask about this", processingWait: "This document is still processing. Please wait for the extracted text and summary.", processingErrorLabel: "Processing note", noExtractedText: "No readable text was extracted from this file.",
    remindersIntro: "Set reminders for instructions you have confirmed with your healthcare professional.", reminderPlaceholder: "e.g. Morning medicine", profileIntro: "Your account details for this session.",
    emergencyWarningTitle: "Important", emergencyWarningBody: "This chatbot cannot call an ambulance, monitor vital signs, or handle a medical emergency. Call emergency services directly and follow their instructions.",
    voiceTranscribed: "Voice transcribed. Review the text, then send it.", micUnsupported: "This browser does not support microphone recording. Try a recent version of Chrome.", micPermission: "Allow microphone access in your browser to use voice input.",
    maxAttachments: "Attach no more than five files to one message.", reminderSaved: "Reminder saved.", uploadedForChat: "File(s) uploaded. Ask a question to use them in the chat.", uploadedToDocuments: "File(s) uploaded to My documents.", readyForQuestion: "Uploaded · ready for your question",
    call108: "Call 108", callDescription: "For a medical emergency in India, call 108 or your local emergency number. Do not wait for a chatbot response.",
    remindersTitle: "Medicine reminders", reminderName: "Reminder title", reminderNotes: "Notes (optional)", reminderDue: "Date and time", addReminder: "Add reminder", noReminders: "No reminders yet.",
    done: "Done", markDone: "Mark done", pending: "Upcoming", completed: "Completed", profileTitle: "Your profile", name: "Name", email: "Email", gender: "Gender", condition: "Medical condition",
    themeLight: "Light mode", themeDark: "Dark mode", micStart: "Start voice input", micStop: "Stop recording", transcribing: "Transcribing voice…", recording: "Recording… click Stop recording to finish.",
    copy: "Copy", listen: "Listen", copied: "Copied", removeAttachment: "Remove attachment", enterHint: "Enter to send · Shift+Enter for a new line", disclaimer: "For information only. Confirm medical decisions with a qualified healthcare professional.",
    uploadError: "Could not upload the selected file.", voiceError: "Could not transcribe the recording.", emptyAnswer: "No response was returned.", emergencyTip: "Emergency support",
  },
  hi: {
    chat: "चैट", documents: "मेरे दस्तावेज़", reminders: "रिमाइंडर", emergency: "आपातकाल", profile: "प्रोफ़ाइल",
    newChat: "नई चैट", search: "बातचीत खोजें", history: "आपकी बातचीत", signedIn: "लॉगिन है", logout: "लॉग आउट",
    renameChat: "नाम बदलें", pinChat: "पिन करें", unpinChat: "पिन हटाएँ", deleteChat: "हटाएँ", renameChatPrompt: "बातचीत का नया नाम लिखें:", deleteChatConfirm: "क्या यह बातचीत और इसके संदेश हटाने हैं?", sidebarHide: "साइडबार बंद करें", sidebarShow: "साइडबार खोलें", pinnedLabel: "पिन किया गया",
    greeting: "आज मैं आपकी कैसे मदद कर सकता हूँ?", subtitle: "प्रश्न पूछें या पिछली बातचीत जारी रखें।",
    placeholder: "अपने स्वास्थ्य या दस्तावेज़ के बारे में पूछें…", send: "संदेश भेजें", empty: "अभी कोई बातचीत नहीं", emptyHint: "शुरू करने के लिए नई चैट बनाएँ।",
    loadError: "चैट इतिहास लोड नहीं हो सका।", createError: "नई चैट नहीं बनाई जा सकी।", saveError: "संदेश नहीं भेजा जा सका।",
    loading: "बातचीत लोड हो रही है…", loadingMessages: "संदेश लोड हो रहे हैं…", generating: "जवाब तैयार हो रहा है…",
    you: "आप", assistant: "AI सहायक", prompt1: "यह दवा किस काम आती है?", prompt2: "लैब रिपोर्ट समझने में मदद करें।",
    prompt3: "मुझे डॉक्टर से क्या पूछना चाहिए?", prompt4: "किसी स्वास्थ्य शब्द को सरलता से समझाएँ।",
    storageNotice: "LangChain + GPT-4o से जवाब बनते हैं और बातचीत आपके खाते में सेव होती है।",
    explainSimply: "सरल भाषा में समझाएँ", translate: "अनुवाद", timetable: "दवा का समय", precautions: "सावधानियाँ", summarize: "सारांश",
    upload: "दस्तावेज़ अपलोड करें", attach: "चैट में जोड़ें", download: "डाउनलोड", delete: "हटाएँ", noDocuments: "अभी कोई दस्तावेज़ अपलोड नहीं है।",
    docsSubtitle: "आपके अपलोड किए गए दस्तावेज़ आपके खाते में सुरक्षित रहते हैं।", documentsTypesHelp: "PDF, Word, टेक्स्ट, PowerPoint, Excel और इमेज फ़ाइलें समर्थित हैं (हर फ़ाइल अधिकतम 10 MB)।", textReady: "टेक्स्ट निकाला गया", imageDocument: "छवि · GPT-4o vision", textMissing: "टेक्स्ट नहीं निकला",
    processingLabel: "प्रोसेस हो रहा है…", completedLabel: "प्रोसेस पूरा हुआ", partialLabel: "टेक्स्ट निकला · सारांश उपलब्ध नहीं", failedLabel: "प्रोसेस विफल", summaryLabel: "सारांश", extractedTextLabel: "निकाला गया टेक्स्ट", viewDetails: "विवरण देखें", close: "बंद करें", noSummary: "अभी कोई सारांश उपलब्ध नहीं है।", documentProcessingTitle: "दस्तावेज़ प्रोसेस हो रहा है", documentProcessingBody: "फ़ाइल को बैकग्राउंड में पढ़ा जा रहा है। टेक्स्ट निकाला जा रहा है और सारांश तैयार हो रहा है।", documentReadyBody: "प्रोसेस पूरा हो गया। सारांश नीचे उपलब्ध है।", documentFailedBody: "दस्तावेज़ को पूरी तरह प्रोसेस नहीं किया जा सका।", stopAudio: "सुनना बंद करें", uploadInProgress: "अपलोड हो रहा है · प्रोसेसिंग शुरू…", askAbout: "इसके बारे में पूछें", processingWait: "यह दस्तावेज़ अभी प्रोसेस हो रहा है। कृपया टेक्स्ट और सारांश तैयार होने तक प्रतीक्षा करें।", processingErrorLabel: "प्रोसेस संबंधी जानकारी", noExtractedText: "इस फ़ाइल से पढ़ने योग्य टेक्स्ट नहीं निकला।",
    remindersIntro: "अपने स्वास्थ्य पेशेवर से पुष्टि किए गए निर्देशों के लिए रिमाइंडर सेट करें।", reminderPlaceholder: "जैसे सुबह की दवा", profileIntro: "इस सत्र के लिए आपके खाते का विवरण।",
    emergencyWarningTitle: "महत्वपूर्ण", emergencyWarningBody: "यह चैटबॉट एम्बुलेंस नहीं बुला सकता और न ही आपातकाल संभाल सकता है। सीधे आपातकालीन सेवाओं को कॉल करें और उनके निर्देशों का पालन करें।",
    voiceTranscribed: "आवाज़ का टेक्स्ट बन गया। भेजने से पहले पढ़ लें।", micUnsupported: "यह ब्राउज़र माइक्रोफ़ोन रिकॉर्डिंग का समर्थन नहीं करता। Chrome का नया संस्करण आज़माएँ।", micPermission: "वॉइस इनपुट के लिए ब्राउज़र में माइक्रोफ़ोन की अनुमति दें।",
    maxAttachments: "एक संदेश में अधिकतम पाँच फ़ाइलें जोड़ें।", reminderSaved: "रिमाइंडर सेव हो गया।", uploadedForChat: "फ़ाइलें अपलोड हुईं। चैट में उपयोग करने के लिए प्रश्न पूछें।", uploadedToDocuments: "फ़ाइलें मेरे दस्तावेज़ में अपलोड हुईं।", readyForQuestion: "अपलोड हुआ · प्रश्न पूछने के लिए तैयार",
    call108: "108 पर कॉल करें", callDescription: "भारत में चिकित्सा आपातकाल में 108 या स्थानीय आपातकालीन नंबर पर कॉल करें। चैटबॉट के जवाब का इंतज़ार न करें।",
    remindersTitle: "दवा रिमाइंडर", reminderName: "रिमाइंडर का नाम", reminderNotes: "नोट (वैकल्पिक)", reminderDue: "तारीख और समय", addReminder: "रिमाइंडर जोड़ें", noReminders: "अभी कोई रिमाइंडर नहीं।",
    done: "पूरा", markDone: "पूरा चिह्नित करें", pending: "बाकी", completed: "पूरे हुए", profileTitle: "आपकी प्रोफ़ाइल", name: "नाम", email: "ईमेल", gender: "लिंग", condition: "स्वास्थ्य समस्या",
    themeLight: "लाइट मोड", themeDark: "डार्क मोड", micStart: "वॉइस इनपुट शुरू करें", micStop: "रिकॉर्डिंग रोकें", transcribing: "आवाज़ का टेक्स्ट बन रहा है…", recording: "रिकॉर्डिंग हो रही है… रोकने के लिए ‘रिकॉर्डिंग रोकें’ दबाएँ।",
    copy: "कॉपी", listen: "सुनें", copied: "कॉपी हो गया", removeAttachment: "अटैचमेंट हटाएँ", enterHint: "भेजने के लिए Enter · नई पंक्ति के लिए Shift+Enter", disclaimer: "केवल जानकारी के लिए। चिकित्सा निर्णय योग्य स्वास्थ्य पेशेवर से पुष्टि करें।",
    uploadError: "फ़ाइल अपलोड नहीं हो सकी।", voiceError: "रिकॉर्डिंग का टेक्स्ट नहीं बन सका।", emptyAnswer: "कोई जवाब नहीं मिला।", emergencyTip: "आपातकालीन सहायता",
  },
  od: {
    chat: "ଚାଟ୍", documents: "ମୋର ଡକ୍ୟୁମେଣ୍ଟ", reminders: "ରିମାଇଣ୍ଡର", emergency: "ଜରୁରୀକାଳୀନ", profile: "ପ୍ରୋଫାଇଲ୍",
    newChat: "ନୂଆ ଚାଟ୍", search: "କଥାବାର୍ତ୍ତା ଖୋଜନ୍ତୁ", history: "ଆପଣଙ୍କ କଥାବାର୍ତ୍ତା", signedIn: "ଲଗଇନ୍ ଅଛି", logout: "ଲଗଆଉଟ୍",
    renameChat: "ନାମ ବଦଳାନ୍ତୁ", pinChat: "ପିନ୍ କରନ୍ତୁ", unpinChat: "ପିନ୍ ହଟାନ୍ତୁ", deleteChat: "ଡିଲିଟ୍", renameChatPrompt: "କଥାବାର୍ତ୍ତାର ନୂଆ ନାମ ଦିଅନ୍ତୁ:", deleteChatConfirm: "ଏହି କଥାବାର୍ତ୍ତା ଏବଂ ଏହାର ସନ୍ଦେଶ ଡିଲିଟ୍ କରିବେ କି?", sidebarHide: "ସାଇଡବାର୍ ବନ୍ଦ କରନ୍ତୁ", sidebarShow: "ସାଇଡବାର୍ ଖୋଲନ୍ତୁ", pinnedLabel: "ପିନ୍ କରାଯାଇଛି",
    greeting: "ଆଜି ମୁଁ ଆପଣଙ୍କୁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?", subtitle: "ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ କିମ୍ବା ପୂର୍ବ କଥାବାର୍ତ୍ତା ଜାରି ରଖନ୍ତୁ।",
    placeholder: "ଆପଣଙ୍କ ସ୍ୱାସ୍ଥ୍ୟ କିମ୍ବା ଡକ୍ୟୁମେଣ୍ଟ ବିଷୟରେ ପଚାରନ୍ତୁ…", send: "ସନ୍ଦେଶ ପଠାନ୍ତୁ", empty: "ଏପର୍ଯ୍ୟନ୍ତ କଥାବାର୍ତ୍ତା ନାହିଁ", emptyHint: "ଆରମ୍ଭ କରିବାକୁ ନୂଆ ଚାଟ୍ ଖୋଲନ୍ତୁ।",
    loadError: "ଚାଟ୍ ଇତିହାସ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।", createError: "ନୂଆ ଚାଟ୍ ତିଆରି ହୋଇପାରିଲା ନାହିଁ।", saveError: "ସନ୍ଦେଶ ପଠାଯାଇପାରିଲା ନାହିଁ।",
    loading: "କଥାବାର୍ତ୍ତା ଲୋଡ୍ ହେଉଛି…", loadingMessages: "ସନ୍ଦେଶ ଲୋଡ୍ ହେଉଛି…", generating: "ଉତ୍ତର ପ୍ରସ୍ତୁତ ହେଉଛି…",
    you: "ଆପଣ", assistant: "AI ସହାୟକ", prompt1: "ଏହି ଔଷଧ କେଉଁ କାମରେ ଲାଗେ?", prompt2: "ଲ୍ୟାବ୍ ରିପୋର୍ଟ ବୁଝିବାରେ ସାହାଯ୍ୟ କରନ୍ତୁ।",
    prompt3: "ଡାକ୍ତରଙ୍କୁ ମୁଁ କ’ଣ ପଚାରିବି?", prompt4: "ଏକ ସ୍ୱାସ୍ଥ୍ୟ ଶବ୍ଦକୁ ସରଳ ଭାବରେ ବୁଝାନ୍ତୁ।",
    storageNotice: "LangChain + GPT-4o ଦ୍ୱାରା ଉତ୍ତର ପ୍ରସ୍ତୁତ ହୁଏ ଏବଂ କଥାବାର୍ତ୍ତା ଆପଣଙ୍କ ଖାତାରେ ସେଭ୍ ହୁଏ।",
    explainSimply: "ସରଳ ଭାବରେ ବୁଝାନ୍ତୁ", translate: "ଅନୁବାଦ", timetable: "ଔଷଧ ସମୟସୂଚୀ", precautions: "ସତର୍କତା", summarize: "ସାରାଂଶ",
    upload: "ଡକ୍ୟୁମେଣ୍ଟ ଅପଲୋଡ୍", attach: "ଚାଟ୍‌ରେ ଯୋଡ଼ନ୍ତୁ", download: "ଡାଉନଲୋଡ୍", delete: "ଡିଲିଟ୍", noDocuments: "ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଡକ୍ୟୁମେଣ୍ଟ ନାହିଁ।",
    docsSubtitle: "ଆପଣଙ୍କ ଅପଲୋଡ୍ ଡକ୍ୟୁମେଣ୍ଟ ଆପଣଙ୍କ ଖାତାରେ ରହିବ।", documentsTypesHelp: "PDF, Word, ଟେକ୍ସଟ୍, PowerPoint, Excel ଏବଂ ଛବି ଫାଇଲ୍ ସମର୍ଥିତ (ପ୍ରତ୍ୟେକ ସର୍ବାଧିକ 10 MB)।", textReady: "ଟେକ୍ସଟ୍ ନିଆଯାଇଛି", imageDocument: "ଛବି · GPT-4o vision", textMissing: "ଟେକ୍ସଟ୍ ମିଳିଲା ନାହିଁ",
    processingLabel: "ପ୍ରକ୍ରିୟା ଚାଲିଛି…", completedLabel: "ପ୍ରକ୍ରିୟା ସମାପ୍ତ", partialLabel: "ଟେକ୍ସଟ୍ ମିଳିଛି · ସାରାଂଶ ନାହିଁ", failedLabel: "ପ୍ରକ୍ରିୟା ବିଫଳ", summaryLabel: "ସାରାଂଶ", extractedTextLabel: "ବାହାର କରାଯାଇଥିବା ଟେକ୍ସଟ୍", viewDetails: "ବିବରଣୀ ଦେଖନ୍ତୁ", close: "ବନ୍ଦ କରନ୍ତୁ", noSummary: "ଏପର୍ଯ୍ୟନ୍ତ ସାରାଂଶ ନାହିଁ।", documentProcessingTitle: "ଡକ୍ୟୁମେଣ୍ଟ ପ୍ରକ୍ରିୟା ଚାଲିଛି", documentProcessingBody: "ଫାଇଲ୍‌ଟି ପୃଷ୍ଠଭୂମିରେ ପଢ଼ାଯାଉଛି। ଟେକ୍ସଟ୍ ବାହାର କରି ସାରାଂଶ ପ୍ରସ୍ତୁତ କରାଯାଉଛି।", documentReadyBody: "ପ୍ରୋସେସିଂ ସମାପ୍ତ। ସାରାଂଶ ତଳେ ଉପଲବ୍ଧ ଅଛି।", documentFailedBody: "ଡକ୍ୟୁମେଣ୍ଟଟି ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରୋସେସ୍ ହୋଇପାରିଲା ନାହିଁ।", stopAudio: "ଶୁଣିବା ବନ୍ଦ କରନ୍ତୁ", uploadInProgress: "ଅପଲୋଡ୍ ହେଉଛି · ପ୍ରକ୍ରିୟା ଆରମ୍ଭ…", askAbout: "ଏହା ବିଷୟରେ ପଚାରନ୍ତୁ", processingWait: "ଏହି ଡକ୍ୟୁମେଣ୍ଟର ପ୍ରକ୍ରିୟା ଚାଲିଛି। ଟେକ୍ସଟ୍ ଓ ସାରାଂଶ ପ୍ରସ୍ତୁତ ହେବା ପର୍ଯ୍ୟନ୍ତ ଅପେକ୍ଷା କରନ୍ତୁ।", processingErrorLabel: "ପ୍ରକ୍ରିୟା ସୂଚନା", noExtractedText: "ଏହି ଫାଇଲ୍‌ରୁ ପଢ଼ିହେବା ଯୋଗ୍ୟ ଟେକ୍ସଟ୍ ମିଳିଲା ନାହିଁ।",
    remindersIntro: "ସ୍ୱାସ୍ଥ୍ୟ ପେଶାଦାରଙ୍କ ସହ ନିଶ୍ଚିତ କରିଥିବା ନିର୍ଦ୍ଦେଶ ପାଇଁ ରିମାଇଣ୍ଡର ସେଟ୍ କରନ୍ତୁ।", reminderPlaceholder: "ଯଥା ସକାଳର ଔଷଧ", profileIntro: "ଏହି ସେସନ୍ ପାଇଁ ଆପଣଙ୍କ ଖାତା ବିବରଣୀ।",
    emergencyWarningTitle: "ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ", emergencyWarningBody: "ଏହି ଚାଟବଟ୍ ଆମ୍ବୁଲାନ୍ସ ଡାକିପାରିବ ନାହିଁ କିମ୍ବା ଜରୁରୀକାଳୀନ ସ୍ଥିତି ସମ୍ଭାଳିପାରିବ ନାହିଁ। ସିଧାସଳଖ ଜରୁରୀକାଳୀନ ସେବାକୁ କଲ୍ କରନ୍ତୁ।",
    voiceTranscribed: "ଭଏସ୍ ଟେକ୍ସଟ୍ ହୋଇଛି। ପଠାଇବା ପୂର୍ବରୁ ଯାଞ୍ଚ କରନ୍ତୁ।", micUnsupported: "ଏହି ବ୍ରାଉଜର୍ ମାଇକ୍ରୋଫୋନ୍ ରେକର୍ଡିଂ ସମର୍ଥନ କରେ ନାହିଁ। ନୂଆ Chrome ବ୍ୟବହାର କରନ୍ତୁ।", micPermission: "ଭଏସ୍ ଇନପୁଟ୍ ପାଇଁ ବ୍ରାଉଜର୍‌ରେ ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ଦିଅନ୍ତୁ।",
    maxAttachments: "ଗୋଟିଏ ସନ୍ଦେଶରେ ସର୍ବାଧିକ ପାଞ୍ଚଟି ଫାଇଲ୍ ଯୋଡ଼ନ୍ତୁ।", reminderSaved: "ରିମାଇଣ୍ଡର ସେଭ୍ ହେଲା।", uploadedForChat: "ଫାଇଲ୍ ଅପଲୋଡ୍ ହେଲା। ଚାଟ୍‌ରେ ବ୍ୟବହାର ପାଇଁ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ।", uploadedToDocuments: "ଫାଇଲ୍ ମୋର ଡକ୍ୟୁମେଣ୍ଟରେ ଅପଲୋଡ୍ ହେଲା।", readyForQuestion: "ଅପଲୋଡ୍ ହେଲା · ପ୍ରଶ୍ନ ପାଇଁ ପ୍ରସ୍ତୁତ",
    call108: "108 କୁ କଲ୍ କରନ୍ତୁ", callDescription: "ଭାରତରେ ଚିକିତ୍ସା ଜରୁରୀକାଳୀନ ସ୍ଥିତିରେ 108 କିମ୍ବା ସ୍ଥାନୀୟ ଜରୁରୀକାଳୀନ ନମ୍ବରକୁ କଲ୍ କରନ୍ତୁ। ଚାଟବଟ୍ ଉତ୍ତର ପାଇଁ ଅପେକ୍ଷା କରନ୍ତୁ ନାହିଁ।",
    remindersTitle: "ଔଷଧ ରିମାଇଣ୍ଡର", reminderName: "ରିମାଇଣ୍ଡର ଶୀର୍ଷକ", reminderNotes: "ଟିପ୍ପଣୀ (ଇଚ୍ଛାଧୀନ)", reminderDue: "ତାରିଖ ଓ ସମୟ", addReminder: "ରିମାଇଣ୍ଡର ଯୋଡ଼ନ୍ତୁ", noReminders: "ଏପର୍ଯ୍ୟନ୍ତ ରିମାଇଣ୍ଡର ନାହିଁ।",
    done: "ସମାପ୍ତ", markDone: "ସମାପ୍ତ ବୋଲି ଚିହ୍ନଟ", pending: "ବାକି", completed: "ସମାପ୍ତ", profileTitle: "ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍", name: "ନାମ", email: "ଇମେଲ୍", gender: "ଲିଙ୍ଗ", condition: "ସ୍ୱାସ୍ଥ୍ୟ ସମସ୍ୟା",
    themeLight: "ଲାଇଟ୍ ମୋଡ୍", themeDark: "ଡାର୍କ ମୋଡ୍", micStart: "ଭଏସ୍ ଇନପୁଟ୍ ଆରମ୍ଭ କରନ୍ତୁ", micStop: "ରେକର୍ଡିଂ ବନ୍ଦ କରନ୍ତୁ", transcribing: "ଭଏସ୍‌ରୁ ଟେକ୍ସଟ୍ ହେଉଛି…", recording: "ରେକର୍ଡିଂ ଚାଲିଛି… ବନ୍ଦ କରିବାକୁ ‘ରେକର୍ଡିଂ ବନ୍ଦ କରନ୍ତୁ’ ଦବାନ୍ତୁ।",
    copy: "କପି", listen: "ଶୁଣନ୍ତୁ", copied: "କପି ହେଲା", removeAttachment: "ଅଟାଚମେଣ୍ଟ ହଟାନ୍ତୁ", enterHint: "ପଠାଇବା ପାଇଁ Enter · ନୂଆ ଧାଡ଼ି ପାଇଁ Shift+Enter", disclaimer: "କେବଳ ସୂଚନା ପାଇଁ। ଚିକିତ୍ସା ନିଷ୍ପତ୍ତି ଯୋଗ୍ୟ ସ୍ୱାସ୍ଥ୍ୟ ପେଶାଦାରଙ୍କ ସହ ନିଶ୍ଚିତ କରନ୍ତୁ।",
    uploadError: "ଫାଇଲ୍ ଅପଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।", voiceError: "ରେକର୍ଡିଂର ଟେକ୍ସଟ୍ ହୋଇପାରିଲା ନାହିଁ।", emptyAnswer: "କୌଣସି ଉତ୍ତର ମିଳିଲା ନାହିଁ।", emergencyTip: "ଜରୁରୀକାଳୀନ ସହାୟତା",
  }
};

workspaceCopy.te = {
  ...workspaceCopy.en,
  chat: "చాట్", documents: "నా పత్రాలు", reminders: "రిమైండర్లు", emergency: "అత్యవసరం", profile: "ప్రొఫైల్",
  newChat: "కొత్త చాట్", search: "సంభాషణలను వెతకండి", history: "మీ సంభాషణలు", signedIn: "లాగిన్ అయ్యారు", logout: "లాగ్ అవుట్",
  renameChat: "పేరు మార్చండి", pinChat: "పిన్ చేయండి", unpinChat: "పిన్ తొలగించండి", deleteChat: "తొలగించండి", renameChatPrompt: "కొత్త సంభాషణ పేరు నమోదు చేయండి:", deleteChatConfirm: "ఈ సంభాషణను మరియు సందేశాలను తొలగించాలా?", sidebarHide: "సైడ్‌బార్ మూసివేయండి", sidebarShow: "సైడ్‌బార్ తెరవండి", pinnedLabel: "పిన్ చేయబడింది",
  greeting: "ఈ రోజు మీకు ఎలా సహాయం చేయగలను?", subtitle: "ప్రశ్న అడగండి లేదా పాత సంభాషణను కొనసాగించండి.", placeholder: "మీ ఆరోగ్యం లేదా పత్రం గురించి అడగండి…", send: "సందేశం పంపండి", empty: "ఇంకా సంభాషణలు లేవు", emptyHint: "ప్రారంభించడానికి కొత్త చాట్ తెరవండి.",
  loadError: "చాట్ చరిత్రను తెరవలేకపోయాం.", createError: "కొత్త చాట్ సృష్టించలేకపోయాం.", saveError: "సందేశాన్ని పంపలేకపోయాం.", loading: "సంభాషణలు లోడ్ అవుతున్నాయి…", loadingMessages: "సందేశాలు లోడ్ అవుతున్నాయి…", generating: "సమాధానం సిద్ధమవుతోంది…",
  you: "మీరు", assistant: "AI సహాయకుడు", prompt1: "ఈ మందు దేనికి ఉపయోగిస్తారు?", prompt2: "ల్యాబ్ రిపోర్ట్‌ను అర్థం చేసుకోవడంలో సహాయం చేయండి.", prompt3: "డాక్టర్‌ను ఏమి అడగాలి?", prompt4: "ఆరోగ్య పదాన్ని సులభంగా వివరించండి.",
  storageNotice: "LangChain + GPT-4o ద్వారా సమాధానాలు రూపొందుతాయి. మీ సంభాషణలు మీ ఖాతాలో సేవ్ అవుతాయి.", explainSimply: "సులభంగా వివరించండి", translate: "అనువదించండి", timetable: "మందుల సమయ పట్టిక", precautions: "జాగ్రత్తలు", summarize: "సారాంశం",
  upload: "పత్రాన్ని అప్‌లోడ్ చేయండి", attach: "చాట్‌కు జోడించండి", download: "డౌన్‌లోడ్", delete: "తొలగించండి", noDocuments: "ఇంకా పత్రాలు అప్‌లోడ్ చేయలేదు.",
  docsSubtitle: "మీరు అప్‌లోడ్ చేసిన పత్రాలు మీ ఖాతాలో ఉంటాయి.", documentsTypesHelp: "PDF, Word, text, PowerPoint, Excel మరియు చిత్ర ఫైళ్లు మద్దతు పొందుతాయి (ప్రతి ఫైల్ గరిష్ఠంగా 10 MB).", textReady: "టెక్స్ట్ తీసుకున్నారు", imageDocument: "చిత్రం · GPT-4o vision", textMissing: "టెక్స్ట్‌ను తీయలేకపోయాం",
  processingLabel: "ప్రాసెస్ అవుతోంది…", completedLabel: "ప్రాసెస్ పూర్తయింది", partialLabel: "టెక్స్ట్ తీసుకున్నారు · సారాంశం లేదు", failedLabel: "ప్రాసెసింగ్ విఫలమైంది", summaryLabel: "సారాంశం", extractedTextLabel: "తీసిన టెక్స్ట్", viewDetails: "వివరాలు చూడండి", close: "మూసివేయండి", noSummary: "ఇంకా సారాంశం అందుబాటులో లేదు.", documentProcessingTitle: "పత్ర ప్రాసెసింగ్", documentProcessingBody: "మీ ఫైల్‌ను బ్యాక్‌గ్రౌండ్‌లో చదువుతున్నాం. టెక్స్ట్ తీసి సారాంశం తయారు చేస్తున్నాం.", documentReadyBody: "ప్రాసెసింగ్ పూర్తయింది. సారాంశం క్రింద ఉంది.", documentFailedBody: "పత్రాన్ని పూర్తిగా ప్రాసెస్ చేయలేకపోయాం.", stopAudio: "వినడం ఆపండి", uploadInProgress: "అప్‌లోడ్ అవుతోంది · ప్రాసెసింగ్ ప్రారంభమైంది…", askAbout: "దీని గురించి అడగండి", processingWait: "ఈ పత్రం ఇంకా ప్రాసెస్ అవుతోంది. టెక్స్ట్ మరియు సారాంశం సిద్ధమయ్యే వరకు వేచి ఉండండి.", processingErrorLabel: "ప్రాసెసింగ్ గమనిక", noExtractedText: "ఈ ఫైల్ నుంచి చదవగలిగే టెక్స్ట్ తీసుకోలేకపోయాం.",
  remindersIntro: "ఆరోగ్య నిపుణుడితో నిర్ధారించిన సూచనల కోసం రిమైండర్లు సెట్ చేయండి.", reminderPlaceholder: "ఉదా. ఉదయం మందు", profileIntro: "ఈ సెషన్‌లో మీ ఖాతా వివరాలు.", emergencyWarningTitle: "ముఖ్యం", emergencyWarningBody: "ఈ చాట్‌బాట్ అంబులెన్స్‌కు కాల్ చేయలేడు లేదా అత్యవసర పరిస్థితిని నిర్వహించలేడు. నేరుగా అత్యవసర సేవలకు కాల్ చేసి వారి సూచనలను అనుసరించండి.",
  voiceTranscribed: "వాయిస్ టెక్స్ట్‌గా మార్చబడింది. పంపే ముందు చదివి నిర్ధారించండి.", micUnsupported: "ఈ బ్రౌజర్ మైక్రోఫోన్ రికార్డింగ్‌కు మద్దతు ఇవ్వదు. తాజా Chrome ప్రయత్నించండి.", micPermission: "వాయిస్ ఇన్‌పుట్ కోసం బ్రౌజర్‌లో మైక్రోఫోన్ అనుమతి ఇవ్వండి.", maxAttachments: "ఒక సందేశానికి గరిష్ఠంగా ఐదు ఫైళ్లను జోడించండి.", reminderSaved: "రిమైండర్ సేవ్ అయింది.", uploadedForChat: "ఫైళ్లు అప్‌లోడ్ అయ్యాయి. చాట్‌లో ఉపయోగించడానికి ప్రశ్న అడగండి.", uploadedToDocuments: "ఫైళ్లు నా పత్రాల్లో అప్‌లోడ్ అయ్యాయి.", readyForQuestion: "అప్‌లోడ్ పూర్తయింది · ప్రశ్నకు సిద్ధం",
  call108: "108కు కాల్ చేయండి", callDescription: "భారతదేశంలో వైద్య అత్యవసర పరిస్థితి ఉంటే 108 లేదా స్థానిక అత్యవసర నంబర్‌కు కాల్ చేయండి. చాట్‌బాట్ సమాధానం కోసం వేచి ఉండవద్దు.", remindersTitle: "మందుల రిమైండర్లు", reminderName: "రిమైండర్ పేరు", reminderNotes: "గమనికలు (ఐచ్ఛికం)", reminderDue: "తేదీ మరియు సమయం", addReminder: "రిమైండర్ జోడించండి", noReminders: "ఇంకా రిమైండర్లు లేవు.",
  done: "పూర్తి", markDone: "పూర్తయినట్లు గుర్తించండి", pending: "రాబోయేది", completed: "పూర్తయింది", profileTitle: "మీ ప్రొఫైల్", name: "పేరు", email: "ఇమెయిల్", gender: "లింగం", condition: "ఆరోగ్య సమస్య", themeLight: "లైట్ మోడ్", themeDark: "డార్క్ మోడ్", micStart: "వాయిస్ ఇన్‌పుట్ ప్రారంభించండి", micStop: "రికార్డింగ్ ఆపండి", transcribing: "వాయిస్‌ను టెక్స్ట్‌గా మార్చుతున్నాం…", recording: "రికార్డింగ్ జరుగుతోంది… ఆపడానికి రికార్డింగ్ ఆపు నొక్కండి.",
  copy: "కాపీ", listen: "వినండి", copied: "కాపీ అయింది", removeAttachment: "జోడించిన ఫైల్‌ను తొలగించండి", enterHint: "పంపడానికి Enter · కొత్త లైన్ కోసం Shift+Enter", disclaimer: "సమాచారం కోసం మాత్రమే. వైద్య నిర్ణయాలను అర్హత కలిగిన ఆరోగ్య నిపుణుడితో నిర్ధారించండి.", uploadError: "ఎంచుకున్న ఫైల్‌ను అప్‌లోడ్ చేయలేకపోయాం.", voiceError: "రికార్డింగ్‌ను టెక్స్ట్‌గా మార్చలేకపోయాం.", emptyAnswer: "సమాధానం రాలేదు.", emergencyTip: "అత్యవసర సహాయం",
};

// REMINDER_UI_STEP2_PATCH: manual reminder UI helpers and persisted settings.
const REMINDER_META_PREFIX = "__AHEA_REMINDER_META_V1__";

function reminderLocalDate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function shiftedReminderDate(date, dayOffset = 0) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + dayOffset);
  return shifted;
}

function createReminderDraft() {
  return {
    title: "",
    category: "medicine",
    repeatMode: "once",
    specificDays: [],
    times: ["08:00"],
    startDate: reminderLocalDate(),
    endDate: "",
    dosage: "",
    notes: "",
  };
}

function parseReminderNotes(notes) {
  const raw = String(notes || "");
  if (raw.startsWith(REMINDER_META_PREFIX)) {
    try {
      const value = JSON.parse(raw.slice(REMINDER_META_PREFIX.length));
      return {
        ...value,
        category: value.category || "medicine",
        repeatMode: value.repeatMode || "once",
        specificDays: Array.isArray(value.specificDays) ? value.specificDays : [],
        times: Array.isArray(value.times) ? value.times : [],
        startDate: value.startDate || "",
        endDate: value.endDate || "",
        dosage: value.dosage || "",
        userNotes: String(value.userNotes || ""),
        enabled: value.enabled !== false,
      };
    } catch {
      // Fall through to treating old notes as plain text.
    }
  }
  return { category: "medicine", repeatMode: "once", specificDays: [], times: [], startDate: "", endDate: "", dosage: "", userNotes: raw, enabled: true };
}

function reminderTimes(reminder) {
  const metadata = parseReminderNotes(reminder?.notes);
  if (Array.isArray(metadata.times) && metadata.times.length) return metadata.times;
  const time = String(reminder?.dueAt || "").slice(11, 16);
  return time ? [time] : [];
}

function isReminderEnabled(reminder) {
  return parseReminderNotes(reminder?.notes).enabled !== false;
}

function formatReminderDateWithWeekday(dateValue, language = "en") {
  if (!dateValue) return "";
  const locale = language === "hi" ? "hi-IN" : language === "od" ? "or-IN" : language === "te" ? "te-IN" : "en-IN";
  const date = new Date(`${dateValue}T12:00:00`);
  return Number.isNaN(date.getTime()) ? dateValue : date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function formatReminderTime(timeValue, language = "en") {
  const match = String(timeValue || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return String(timeValue || "");
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
  const locale = language === "hi" ? "hi-IN" : language === "od" ? "or-IN" : language === "te" ? "te-IN" : "en-IN";
  return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true });
}

function reminderRunsOnDate(reminder, dateValue) {
  if (!isReminderEnabled(reminder)) return false;
  const metadata = parseReminderNotes(reminder?.notes);
  const dueDate = String(reminder?.dueAt || "").slice(0, 10);
  const startDate = metadata.startDate || dueDate;
  const repeatMode = metadata.repeatMode || "once";
  if (!dateValue || !startDate || dateValue < startDate) return false;
  if (metadata.endDate && dateValue > metadata.endDate) return false;
  if (repeatMode === "once") return dateValue === startDate;
  if (repeatMode === "daily") return true;
  if (repeatMode === "specific") {
    const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${dateValue}T12:00:00`).getDay()];
    return Array.isArray(metadata.specificDays) && metadata.specificDays.includes(weekday);
  }
  return dateValue === dueDate;
}

function findNextReminderOccurrence(reminders = [], now = new Date()) {
  let best = null;
  const today = reminderLocalDate(now);
  for (const reminder of reminders) {
    if (reminder?.completed || !isReminderEnabled(reminder)) continue;
    const metadata = parseReminderNotes(reminder?.notes);
    const startDate = metadata.startDate || String(reminder?.dueAt || "").slice(0, 10);
    if (!startDate) continue;
    const times = reminderTimes(reminder);
    if (!times.length) continue;
    for (let offset = 0; offset <= 370; offset += 1) {
      const targetDate = reminderLocalDate(shiftedReminderDate(new Date(`${today}T12:00:00`), offset));
      if (metadata.endDate && targetDate > metadata.endDate) break;
      if (targetDate < startDate || !reminderRunsOnDate(reminder, targetDate)) continue;
      for (const time of times) {
        const candidateAt = `${targetDate}T${time}`;
        const candidateDate = new Date(candidateAt);
        if (Number.isNaN(candidateDate.getTime()) || candidateDate < now) continue;
        if (!best || candidateDate < new Date(best.nextAt)) best = { ...reminder, nextAt: candidateAt };
      }
      if (best && best.nextAt.startsWith(targetDate)) break;
    }
  }
  return best;
}

function formatReminderDate(dateValue, language = "en") {
  if (!dateValue) return "";
  const locale = language === "hi" ? "hi-IN" : language === "od" ? "or-IN" : "en-IN";
  const date = new Date(`${dateValue}T12:00:00`);
  return Number.isNaN(date.getTime()) ? dateValue : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

function formatReminderDateTime(value, language = "en") {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return String(value).replace("T", " ");
  const locale = language === "hi" ? "hi-IN" : language === "od" ? "or-IN" : "en-IN";
  return date.toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatReminderCountdown(targetAt, now = new Date()) {
  if (!targetAt) return "";
  const targetDate = new Date(targetAt);
  const diffMs = targetDate.getTime() - now.getTime();
  if (diffMs <= 0) return "due now";
  const diffMins = Math.round(diffMs / 60000);
  if (diffMins <= 1) return "in 1 min";
  if (diffMins < 60) return `in ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  const remMins = diffMins % 60;
  if (diffHours < 24) {
    return remMins > 0 ? `in ${diffHours} hr ${remMins} min` : `in ${diffHours} hr`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? "tomorrow" : `in ${diffDays} days`;
}

function getReminderNextOccurrence(reminder, now = new Date()) {
  if (reminder?.completed || !isReminderEnabled(reminder)) return null;
  const metadata = parseReminderNotes(reminder?.notes);

  if (metadata.snoozeUntil) {
    const snoozeDateObj = new Date(metadata.snoozeUntil);
    if (!Number.isNaN(snoozeDateObj.getTime()) && snoozeDateObj > now) {
      const sh = String(snoozeDateObj.getHours()).padStart(2, "0");
      const sm = String(snoozeDateObj.getMinutes()).padStart(2, "0");
      const sDate = reminderLocalDate(snoozeDateObj);
      const targetTime = metadata.snoozedTime || `${sh}:${sm}`;
      const targetDate = metadata.snoozedDate || sDate;
      const isLogged = (reminder.logs || []).some(
        (l) => l.scheduledDate === targetDate && l.scheduledTime === targetTime && (l.status === "taken" || l.status === "skipped")
      );
      if (!isLogged) {
        return {
          nextAt: metadata.snoozeUntil,
          time: `${sh}:${sm}`,
          date: sDate,
          snoozed: true,
        };
      }
    }
  }

  const startDate = metadata.startDate || String(reminder?.dueAt || "").slice(0, 10);
  if (!startDate) return null;
  const times = reminderTimes(reminder);
  if (!times.length) return null;
  const today = reminderLocalDate(now);
  for (let offset = 0; offset <= 365; offset += 1) {
    const targetDate = reminderLocalDate(shiftedReminderDate(new Date(`${today}T12:00:00`), offset));
    if (metadata.endDate && targetDate > metadata.endDate) break;
    if (targetDate < startDate || !reminderRunsOnDate(reminder, targetDate)) continue;
    for (const time of times) {
      const candidateAt = `${targetDate}T${time}:00`;
      const candidateDate = new Date(candidateAt);
      if (candidateDate < now) continue;
      const isLogged = (reminder.logs || []).some(
        (l) => l.scheduledDate === targetDate && l.scheduledTime === time && (l.status === "taken" || l.status === "skipped")
      );
      if (isLogged) continue;
      return { nextAt: candidateAt, time, date: targetDate };
    }
  }
  return null;
}

function playReminderChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.5);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880.00, now + 0.18);
    gain2.gain.setValueAtTime(0.25, now + 0.18);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.18);
    osc2.stop(now + 0.8);
  } catch {
    // audio policy
  }
}

function renderCategoryIcon(category) {
  if (category === "appointment") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v16M4 12h16"/>
      </svg>
    );
  }
  if (category === "test") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 2v7.31L4.1 20.1a2 2 0 0 0 1.7 2.9h12.4a2 2 0 0 0 1.7-2.9L14 9.31V2"/>
        <path d="M8.5 2h7"/>
      </svg>
    );
  }
  if (category === "other") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/>
      <path d="m8.5 8.5 7 7"/>
    </svg>
  );
}

// REMINDER_TIME_PRESCRIPTION_FIX_V2: deduplicate medicine names across saved documents
// and keep regimen fragments out of the medicine-name field.
function collectMedicineSuggestions(documents = []) {
  const found = new Map();
  const medicinePattern = /\b(?:tab(?:let)?|cap(?:sule)?|syrup|inj(?:ection)?|drops?|ointment)\.?\s+([A-Za-z][A-Za-z0-9/+.-]*(?:\s+(?!to\b|for\b|in\b|at\b|before\b|after\b|take\b|taken\b|three\b|twice\b|once\b|every\b|daily\b|morning\b|afternoon\b|evening\b|night\b|day\b|days\b|times\b|with\b|and\b|or\b|the\b|a\b|an\b)[A-Za-z0-9][A-Za-z0-9/+.-]*){0,2}(?:\s+\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))?)/gi;
  const supportedExtensions = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp", ".doc", ".docx", ".txt"]);

  for (const document of documents) {
    if (!document || (document.processingStatus && document.processingStatus !== "completed")) continue;
    if (document.extension && !supportedExtensions.has(String(document.extension).toLowerCase())) continue;
    const source = String(document.extractedText || document.summary || "")
      .replace(/\*\*/g, "")
      .replace(/\u00a0/g, " ");
    if (!source.trim()) continue;

    let match;
    while ((match = medicinePattern.exec(source)) !== null) {
      const rawName = String(match[1] || "").replace(/\s+/g, " ").replace(/[,;:.]+$/g, "").trim();
      const regimenMatch = rawName.match(/\s+(\d+(?:\.\d+)?\s*[-–/]\s*\d+(?:\.\d+)?(?:\s*[-–/]\s*\d+(?:\.\d+)?)?)\s*$/);
      const name = rawName
        .replace(/\s+\d+(?:\.\d+)?\s*[-–/]\s*\d+(?:\.\d+)?(?:\s*[-–/]\s*\d+(?:\.\d+)?)?\s*$/, "")
        .replace(/\s+/g, " ")
        .replace(/[,;:.]+$/g, "")
        .trim();
      if (name.length < 2 || name.length > 80) continue;
      if (/^(three|twice|once|morning|afternoon|evening|night|daily|times|before|after|taken|take|the|for|in)$/i.test(name)) continue;

      const tailStart = match.index + match[0].length;
      const remainder = source.slice(tailStart, tailStart + 220);
      const boundaries = [remainder.indexOf("\n"), remainder.indexOf(".")].filter((value) => value >= 0);
      const end = boundaries.length ? Math.min(...boundaries) : remainder.length;
      const followingInstructions = remainder.slice(0, end).replace(/^[\s,;:—-]+/, "").trim();
      const instructionParts = [];
      if (regimenMatch) instructionParts.push(`Prescription notation: ${regimenMatch[1].replace(/\s+/g, "")}`);
      if (followingInstructions) instructionParts.push(followingInstructions);
      const instructions = instructionParts.join("; ").slice(0, 180);

      // Dedupe on the normalized medicine name, not document ID. If the same
      // medicine appears in several uploads, retain the entry with more useful text.
      const normalizedName = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const key = `medicine::${normalizedName}`;
      const candidate = {
        key,
        name,
        documentId: document.id ?? null,
        documentName: document.originalName || "Uploaded prescription",
        instructions,
      };
      const existing = found.get(key);
      if (!existing || candidate.instructions.length > existing.instructions.length) {
        found.set(key, candidate);
      }
    }
    medicinePattern.lastIndex = 0;
  }

  return [...found.values()].slice(0, 100);
}

const reminderUiCopy = {
  en: {
    setReminder: "Set reminder", editReminder: "Edit reminder", edit: "Edit", update: "Update reminder", enabled: "Enabled", disabled: "Disabled", markTaken: "Mark as taken", undoTaken: "Undo completed", chooseAtLeastOneDay: "Choose at least one day for this reminder.", endBeforeStart: "The end date must be on or after the start date.", fillPrescription: "Fill from my prescription", chooseMedicine: "Choose a medicine…", customOption: "Custom — enter manually", prescriptionHelp: "Select a saved medicine to fill its available details, or choose Custom to enter them yourself.", uniqueMedicineOptions: "unique medicine option(s) found.", noMedicineFound: "No medicine names found in processed prescriptions", manualNameHint: "You can also type the medicine name below.", type: "Reminder type", medicine: "Medicine", appointment: "Appointment", test: "Test", other: "Other", title: "Reminder title", medicineName: "Medicine name", appointmentName: "Appointment name", testName: "Test name", otherName: "What should we remind you about?", repeat: "Repeat", once: "One time", daily: "Every day", specific: "Specific days", times: "Times", addTime: "Custom time", maxTimes: "You can add up to 5 times.", startDate: "Start date", endDate: "End date (optional)", notes: "Notes (optional)", customTiming: "Custom timing / instructions (optional)", customTimeHelp: "Choose Morning, Afternoon or Night, or enter any exact time in each field. These are shortcuts, not medical instructions.", notesPlaceholder: "e.g. after meals, before bed, or other instructions…", save: "Save reminder", cancel: "Cancel", todaySchedule: "Today's schedule", next: "Next", allReminders: "All reminders", nothingScheduled: "Nothing scheduled for this day", progress: "taken", completed: "Completed", upcoming: "Upcoming", previousDay: "Previous day", nextDay: "Next day", showToday: "Today", morning: "Morning 08:00 AM", afternoon: "Afternoon 01:00 PM", evening: "Evening 06:00 PM", night: "Night 09:00 PM", weekdays: [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"], ["sat", "Sat"], ["sun", "Sun"]],
  },
  hi: {
    setReminder: "रिमाइंडर सेट करें", editReminder: "रिमाइंडर संपादित करें", edit: "संपादित करें", update: "रिमाइंडर अपडेट करें", enabled: "चालू", disabled: "बंद", markTaken: "दवा ली", undoTaken: "पूरा नहीं हुआ करें", chooseAtLeastOneDay: "इस रिमाइंडर के लिए कम से कम एक दिन चुनें।", endBeforeStart: "समाप्ति तारीख, शुरू होने की तारीख के बराबर या उसके बाद होनी चाहिए।", fillPrescription: "मेरी पर्ची से भरें", chooseMedicine: "दवा चुनें…", customOption: "कस्टम — खुद दर्ज करें", prescriptionHelp: "सहेजी गई दवा चुनकर उपलब्ध जानकारी भरें, या खुद जानकारी दर्ज करने के लिए कस्टम चुनें।", uniqueMedicineOptions: "अलग-अलग दवा विकल्प मिले।", noMedicineFound: "प्रोसेस की गई पर्ची में दवा का नाम नहीं मिला", manualNameHint: "आप नीचे दवा का नाम खुद भी लिख सकते हैं।", type: "रिमाइंडर का प्रकार", medicine: "दवा", appointment: "अपॉइंटमेंट", test: "जाँच", other: "अन्य", title: "रिमाइंडर का नाम", medicineName: "दवा का नाम", appointmentName: "अपॉइंटमेंट का नाम", testName: "जाँच का नाम", otherName: "किस बात की याद दिलाएँ?", repeat: "दोहराएँ", once: "एक बार", daily: "हर दिन", specific: "चुने हुए दिन", times: "समय", addTime: "कस्टम समय जोड़ें", maxTimes: "अधिकतम 5 समय जोड़ सकते हैं।", startDate: "शुरू होने की तारीख", endDate: "समाप्ति तारीख (वैकल्पिक)", notes: "नोट (वैकल्पिक)", customTiming: "कस्टम समय / निर्देश (वैकल्पिक)", customTimeHelp: "सुबह, दोपहर या रात चुनें, या हर फ़ील्ड में अपना सटीक समय डालें। ये केवल शॉर्टकट हैं, चिकित्सकीय निर्देश नहीं।", notesPlaceholder: "जैसे भोजन के बाद, सोने से पहले, या अन्य निर्देश…", save: "रिमाइंडर सेव करें", cancel: "रद्द करें", todaySchedule: "आज का शेड्यूल", next: "अगला", allReminders: "सभी रिमाइंडर", nothingScheduled: "इस दिन के लिए कुछ तय नहीं है", progress: "लिए गए", completed: "पूरा हुआ", upcoming: "आने वाला", previousDay: "पिछला दिन", nextDay: "अगला दिन", showToday: "आज", morning: "सुबह 08:00 बजे", afternoon: "दोपहर 01:00 बजे", evening: "शाम 06:00 बजे", night: "रात 09:00 बजे", weekdays: [["mon", "सोम"], ["tue", "मंगल"], ["wed", "बुध"], ["thu", "गुरु"], ["fri", "शुक्र"], ["sat", "शनि"], ["sun", "रवि"]],
  },
  od: {
    setReminder: "ରିମାଇଣ୍ଡର ସେଟ୍ କରନ୍ତୁ", editReminder: "ରିମାଇଣ୍ଡର ସମ୍ପାଦନ କରନ୍ତୁ", edit: "ସମ୍ପାଦନ", update: "ରିମାଇଣ୍ଡର ଅପଡେଟ୍ କରନ୍ତୁ", enabled: "ଚାଲୁ", disabled: "ବନ୍ଦ", markTaken: "ନିଆଯାଇଛି ବୋଲି ଚିହ୍ନଟ କରନ୍ତୁ", undoTaken: "ସମାପ୍ତି ଫେରାନ୍ତୁ", chooseAtLeastOneDay: "ଏହି ରିମାଇଣ୍ଡର ପାଇଁ ଅତି କମରେ ଗୋଟିଏ ଦିନ ବାଛନ୍ତୁ।", endBeforeStart: "ଶେଷ ତାରିଖ ଆରମ୍ଭ ତାରିଖଠାରୁ ପୂର୍ବରୁ ହୋଇପାରିବ ନାହିଁ।", fillPrescription: "ମୋ ପ୍ରେସକ୍ରିପ୍ସନ୍‌ରୁ ଭରନ୍ତୁ", chooseMedicine: "ଔଷଧ ବାଛନ୍ତୁ…", customOption: "କଷ୍ଟମ୍ — ନିଜେ ଲେଖନ୍ତୁ", prescriptionHelp: "ସଂରକ୍ଷିତ ଔଷଧ ବାଛି ଉପଲବ୍ଧ ବିବରଣୀ ଭରନ୍ତୁ, କିମ୍ବା ନିଜେ ଲେଖିବା ପାଇଁ କଷ୍ଟମ୍ ବାଛନ୍ତୁ।", uniqueMedicineOptions: "ଅଲଗା ଔଷଧ ବିକଳ୍ପ ମିଳିଲା।", noMedicineFound: "ପ୍ରୋସେସ୍ ହୋଇଥିବା ପ୍ରେସକ୍ରିପ୍ସନ୍‌ରେ ଔଷଧ ନାମ ମିଳିଲା ନାହିଁ", manualNameHint: "ଆପଣ ତଳେ ଔଷଧର ନାମ ନିଜେ ମଧ୍ୟ ଲେଖିପାରିବେ।", type: "ରିମାଇଣ୍ଡର ପ୍ରକାର", medicine: "ଔଷଧ", appointment: "ଆପଏଣ୍ଟମେଣ୍ଟ", test: "ପରୀକ୍ଷା", other: "ଅନ୍ୟାନ୍ୟ", title: "ରିମାଇଣ୍ଡର ଶୀର୍ଷକ", medicineName: "ଔଷଧ ନାମ", appointmentName: "ଆପଏଣ୍ଟମେଣ୍ଟ ନାମ", testName: "ପରୀକ୍ଷା ନାମ", otherName: "କେଉଁ କଥା ମନେ ପକାଇବାକୁ ଚାହାଁନ୍ତି?", repeat: "ପୁନରାବୃତ୍ତି", once: "ଥରେ", daily: "ପ୍ରତିଦିନ", specific: "ନିର୍ଦ୍ଦିଷ୍ଟ ଦିନ", times: "ସମୟ", addTime: "ନିଜସ୍ୱ ସମୟ ଯୋଡ଼ନ୍ତୁ", maxTimes: "ସର୍ବାଧିକ 5ଟି ସମୟ ଯୋଡ଼ିପାରିବେ।", startDate: "ଆରମ୍ଭ ତାରିଖ", endDate: "ଶେଷ ତାରିଖ (ଇଚ୍ଛାଧୀନ)", notes: "ଟିପ୍ପଣୀ (ଇଚ୍ଛାଧୀନ)", customTiming: "ନିଜସ୍ୱ ସମୟ / ନିର୍ଦ୍ଦେଶ (ଇଚ୍ଛାଧୀନ)", customTimeHelp: "ସକାଳ, ଅପରାହ୍ନ କିମ୍ବା ରାତି ବାଛନ୍ତୁ, କିମ୍ବା ପ୍ରତ୍ୟେକ ଫିଲ୍ଡରେ ନିଜ ସଠିକ୍ ସମୟ ଦିଅନ୍ତୁ। ଏଗୁଡ଼ିକ କେବଳ ଶର୍ଟକଟ୍, ଚିକିତ୍ସା ନିର୍ଦ୍ଦେଶ ନୁହେଁ।", notesPlaceholder: "ଯଥା ଖାଇବା ପରେ, ଶୋଇବା ପୂର୍ବରୁ କିମ୍ବା ଅନ୍ୟ ନିର୍ଦ୍ଦେଶ…", save: "ରିମାଇଣ୍ଡର ସେଭ୍ କରନ୍ତୁ", cancel: "ବାତିଲ୍ କରନ୍ତୁ", todaySchedule: "ଆଜିର ସୂଚୀ", next: "ପରବର୍ତ୍ତୀ", allReminders: "ସମସ୍ତ ରିମାଇଣ୍ଡର", nothingScheduled: "ଏହି ଦିନ ପାଇଁ କିଛି ନିର୍ଦ୍ଧାରିତ ନାହିଁ", progress: "ନିଆଯାଇଛି", completed: "ସମାପ୍ତ", upcoming: "ଆସୁଛି", previousDay: "ପୂର୍ବ ଦିନ", nextDay: "ପର ଦିନ", showToday: "ଆଜି", morning: "ସକାଳ 08:00", afternoon: "ଅପରାହ୍ନ 01:00", evening: "ସନ୍ଧ୍ୟା 06:00", night: "ରାତି 09:00", weekdays: [["mon", "ସୋମ"], ["tue", "ମଙ୍ଗଳ"], ["wed", "ବୁଧ"], ["thu", "ଗୁରୁ"], ["fri", "ଶୁକ୍ର"], ["sat", "ଶନି"], ["sun", "ରବି"]],
  },
};

function renderInlineMarkdown(value, keyPrefix) {
  const parts = String(value).split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</code>;
    return <span key={`${keyPrefix}-${index}`}>{part}</span>;
  });
}

function splitMarkdownTableRow(line) {
  let value = String(line || "").trim();
  if (!value.includes("|")) return null;
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);
  const cells = value.split("|").map((cell) => cell.trim());
  return cells.length > 1 ? cells : null;
}

function isMarkdownTableSeparator(line) {
  const cells = splitMarkdownTableRow(line);
  return Boolean(cells && cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, ""))));
}

function FormattedMessage({ content }) {
  const lines = String(content || "").split(/\r?\n/);
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const headerCells = splitMarkdownTableRow(lines[index]);
    if (headerCells && index + 1 < lines.length && isMarkdownTableSeparator(lines[index + 1])) {
      const bodyRows = [];
      let rowIndex = index + 2;
      while (rowIndex < lines.length) {
        const rowLine = lines[rowIndex].trim();
        const cells = splitMarkdownTableRow(rowLine);
        if (!rowLine || !cells || isMarkdownTableSeparator(rowLine)) break;
        bodyRows.push(cells);
        rowIndex += 1;
      }

      blocks.push(
        <div className="formatted-table-wrap" key={`table-${index}`}>
          <table className="formatted-message-table">
            <thead>
              <tr>
                {headerCells.map((cell, cellIndex) => (
                  <th key={`table-head-${index}-${cellIndex}`} scope="col">
                    {renderInlineMarkdown(cell, `table-head-inline-${index}-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowNumber) => (
                <tr key={`table-row-${index}-${rowNumber}`}>
                  {headerCells.map((_, cellIndex) => (
                    <td key={`table-cell-${index}-${rowNumber}-${cellIndex}`}>
                      {renderInlineMarkdown(row[cellIndex] || "—", `table-inline-${index}-${rowNumber}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      index = rowIndex;
      continue;
    }

    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) {
      blocks.push(<div className="formatted-message-gap" key={`gap-${index}`} />);
      index += 1;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?$/);
    if (heading) {
      const level = heading[1].length;
      const HeadingTag = level <= 2 ? "h2" : level === 3 ? "h3" : "h4";
      blocks.push(
        <HeadingTag className={`formatted-heading-${level}`} key={`heading-${index}`}>
          {renderInlineMarkdown(heading[2], `h-${index}`)}
        </HeadingTag>,
      );
      index += 1;
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bullet) {
      blocks.push(
        <p className="formatted-list-line" key={`bullet-${index}`}>
          <span aria-hidden="true">•</span><span>{renderInlineMarkdown(bullet[1], `b-${index}`)}</span>
        </p>,
      );
      index += 1;
      continue;
    }

    const numbered = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (numbered) {
      blocks.push(
        <p className="formatted-list-line numbered" key={`number-${index}`}>
          <span aria-hidden="true">{numbered[1]}.</span><span>{renderInlineMarkdown(numbered[2], `n-${index}`)}</span>
        </p>,
      );
      index += 1;
      continue;
    }

    blocks.push(<p key={`p-${index}`}>{renderInlineMarkdown(trimmed, `p-${index}`)}</p>);
    index += 1;
  }

  return <div className="formatted-message-content">{blocks}</div>;
}

const emergencyPageCopy = {
  en: {
    title: "Emergency & Hospitals", subtitle: "Emergency numbers, nearby hospitals and first aid — free and available any time.",
    immediate: "24/7 IMMEDIATE EMERGENCY ACTION", urgentTitle: "Need urgent medical help?",
    urgentBody: "Severe chest pain, difficulty breathing, heavy bleeding, sudden weakness on one side, snake bite or poisoning — call for emergency help now.",
    callAmbulance: "Call ambulance (108)", nationalCall: "Call emergency (112)", shareLocation: "Share my location",
    helplinesTitle: "Emergency helplines", nearbyTitle: "Nearby hospitals & clinics",
    nearbySubtitle: "Hospitals, PHCs, clinics and pharmacies around you, sorted by distance.",
    searchPlaceholder: "Search village, town or hospital…", search: "Search", call: "Call", useLocation: "Use my location",
    locationPrompt: "Allow location access to find nearby facilities, or search for a town or hospital.", locating: "Getting your location…", loadingPlaces: "Finding nearby health facilities…",
    locationReady: "Location ready", locationDenied: "Location access was denied. Allow it in your browser or search for a place.",
    locationUnavailable: "Could not determine your location. Search for a nearby town or hospital instead.",
    searchFailed: "Could not find that place. Try a nearby town, area or hospital name.", placesFailed: "Nearby facilities could not be loaded. Please retry or use the map search.",
    noResults: "No nearby facilities found within 10 km. Try searching a nearby town or hospital.",
    all: "All", hospitals: "Hospitals", clinics: "PHC / Clinics", pharmacies: "Pharmacies", emergencyOnly: "24×7 / Emergency",
    directions: "Directions", map: "Map", unnamed: "Unnamed facility", addressMissing: "Address not listed",
    firstAidTitle: "First-aid guidance", firstAidSubtitle: "Choose an emergency to see immediate steps while help is on the way. For serious emergencies, call 112 or 108.",
    whenGetHelp: "When to get help", doNot: "Do NOT", listen: "Listen", stopListening: "Stop listening", explainLanguage: "Explain in my language",
    listenUnavailable: "Text-to-speech is unavailable in this browser.", readyLocation: "Near", locationBased: "Results are sorted by distance from the selected location.",
    mapPrompt: "Use your location or search for a place to show the map.", mapLink: "Open map", dataAttribution: "Map and facility information from OpenStreetMap contributors. Availability and details may be incomplete; call ahead if possible.",
    guidanceDisclaimer: "First-aid guidance is not a substitute for emergency care. Follow the emergency dispatcher’s instructions.",
    helplines: [
      { title: "National emergency", number: "112", detail: "Police · Fire · Ambulance", eyebrow: "EMERGENCY", tone: "blue", icon: "🛡" },
      { title: "Ambulance", number: "108", detail: "Odisha emergency ambulance", eyebrow: "AMBULANCE", tone: "red", icon: "🚑" },
      { title: "Janani ambulance", number: "102", detail: "Maternal and child transport", eyebrow: "MOTHER & CHILD", tone: "pink", icon: "♡" },
      { title: "Police", number: "100", detail: "Police assistance", eyebrow: "POLICE", tone: "blue", icon: "◉" },
      { title: "Fire service", number: "101", detail: "Fire and rescue", eyebrow: "FIRE & RESCUE", tone: "orange", icon: "♨" },
      { title: "Women helpline", number: "181", detail: "Women in distress", eyebrow: "WOMEN", tone: "purple", icon: "♡" },
      { title: "Child helpline", number: "1098", detail: "Children needing support", eyebrow: "CHILD SUPPORT", tone: "green", icon: "✚" },
      { title: "Tele-MANAS", number: "14416", detail: "Mental health support", eyebrow: "MENTAL HEALTH", tone: "violet", icon: "♥" },
    ],
  },
  hi: {
    title: "आपातकाल और अस्पताल", subtitle: "आपातकालीन नंबर, नज़दीकी अस्पताल और प्राथमिक उपचार — किसी भी समय उपलब्ध।",
    immediate: "24/7 तत्काल आपातकालीन सहायता", urgentTitle: "तुरंत चिकित्सा सहायता चाहिए?",
    urgentBody: "सीने में तेज़ दर्द, साँस लेने में कठिनाई, बहुत अधिक रक्तस्राव, शरीर के एक तरफ अचानक कमजोरी, साँप का काटना या ज़हर — तुरंत आपातकालीन सहायता लें।",
    callAmbulance: "एम्बुलेंस बुलाएँ (108)", nationalCall: "आपातकालीन कॉल (112)", shareLocation: "मेरी लोकेशन साझा करें",
    helplinesTitle: "आपातकालीन हेल्पलाइन", nearbyTitle: "नज़दीकी अस्पताल और क्लिनिक",
    nearbySubtitle: "आपके आसपास के अस्पताल, PHC, क्लिनिक और फार्मेसी — दूरी के अनुसार।",
    searchPlaceholder: "गाँव, शहर या अस्पताल खोजें…", search: "खोजें", call: "कॉल", useLocation: "मेरी लोकेशन इस्तेमाल करें",
    locationPrompt: "नज़दीकी सुविधाएँ खोजने के लिए लोकेशन की अनुमति दें या शहर/अस्पताल खोजें।", locating: "लोकेशन प्राप्त हो रही है…", loadingPlaces: "नज़दीकी स्वास्थ्य सुविधाएँ खोजी जा रही हैं…",
    locationReady: "लोकेशन तैयार", locationDenied: "लोकेशन की अनुमति नहीं मिली। ब्राउज़र सेटिंग बदलें या स्थान खोजें।",
    locationUnavailable: "लोकेशन प्राप्त नहीं हो सकी। पास का शहर या अस्पताल खोजें।",
    searchFailed: "यह स्थान नहीं मिला। पास का शहर, इलाका या अस्पताल खोजें।", placesFailed: "नज़दीकी सुविधाएँ लोड नहीं हो सकीं। फिर कोशिश करें या मैप खोजें।",
    noResults: "10 किमी के अंदर सुविधा नहीं मिली। पास का शहर या अस्पताल खोजें।",
    all: "सभी", hospitals: "अस्पताल", clinics: "PHC / क्लिनिक", pharmacies: "फार्मेसी", emergencyOnly: "24×7 / आपातकाल",
    directions: "रास्ता देखें", map: "मैप", unnamed: "बिना नाम की सुविधा", addressMissing: "पता उपलब्ध नहीं",
    firstAidTitle: "प्राथमिक उपचार की जानकारी", firstAidSubtitle: "मदद आने तक के कदम देखने के लिए स्थिति चुनें। गंभीर स्थिति में 112 या 108 पर कॉल करें।",
    whenGetHelp: "कब मदद लें", doNot: "यह न करें", listen: "सुनें", stopListening: "सुनना रोकें", explainLanguage: "मेरी भाषा में समझाएँ",
    listenUnavailable: "इस ब्राउज़र में टेक्स्ट-टू-स्पीच उपलब्ध नहीं है।", readyLocation: "यहाँ के पास", locationBased: "नतीजे चुनी गई लोकेशन से दूरी के अनुसार हैं।",
    mapPrompt: "मैप दिखाने के लिए लोकेशन इस्तेमाल करें या स्थान खोजें।", mapLink: "मैप खोलें", dataAttribution: "मैप और सुविधा जानकारी OpenStreetMap योगदानकर्ताओं से है। जानकारी अधूरी हो सकती है; संभव हो तो पहले कॉल करें।",
    guidanceDisclaimer: "यह प्राथमिक उपचार आपातकालीन चिकित्सा का विकल्प नहीं है। आपातकालीन डिस्पैचर के निर्देशों का पालन करें।",
    helplines: [
      { title: "राष्ट्रीय आपातकाल", number: "112", detail: "पुलिस · अग्निशमन · एम्बुलेंस", eyebrow: "आपातकाल", tone: "blue", icon: "🛡" },
      { title: "एम्बुलेंस", number: "108", detail: "ओडिशा आपातकालीन एम्बुलेंस", eyebrow: "एम्बुलेंस", tone: "red", icon: "🚑" },
      { title: "जननी एम्बुलेंस", number: "102", detail: "माता और शिशु परिवहन", eyebrow: "माता और शिशु", tone: "pink", icon: "♡" },
      { title: "पुलिस", number: "100", detail: "पुलिस सहायता", eyebrow: "पुलिस", tone: "blue", icon: "◉" },
      { title: "अग्निशमन सेवा", number: "101", detail: "आग और बचाव", eyebrow: "आग और बचाव", tone: "orange", icon: "♨" },
      { title: "महिला हेल्पलाइन", number: "181", detail: "संकट में महिलाओं के लिए", eyebrow: "महिला सहायता", tone: "purple", icon: "♡" },
      { title: "बाल हेल्पलाइन", number: "1098", detail: "सहायता की ज़रूरत वाले बच्चे", eyebrow: "बाल सहायता", tone: "green", icon: "✚" },
      { title: "टेली-मानस", number: "14416", detail: "मानसिक स्वास्थ्य सहायता", eyebrow: "मानसिक स्वास्थ्य", tone: "violet", icon: "♥" },
    ],
  },
  od: {
    title: "ଜରୁରୀକାଳୀନ ସହାୟତା ଓ ହସ୍ପିଟାଲ୍", subtitle: "ଜରୁରୀ ନମ୍ବର, ନିକଟସ୍ଥ ହସ୍ପିଟାଲ୍ ଏବଂ ପ୍ରାଥମିକ ଚିକିତ୍ସା — ଯେକୌଣସି ସମୟରେ।",
    immediate: "24/7 ତୁରନ୍ତ ଜରୁରୀ ସହାୟତା", urgentTitle: "ତୁରନ୍ତ ଡାକ୍ତରୀ ସହାୟତା ଦରକାର କି?",
    urgentBody: "ଛାତିରେ ଭୀଷଣ ଯନ୍ତ୍ରଣା, ଶ୍ୱାସକଷ୍ଟ, ଅଧିକ ରକ୍ତସ୍ରାବ, ଶରୀରର ଗୋଟିଏ ପାଖ ହଠାତ୍ ଦୁର୍ବଳ ହେବା, ସାପ କାମୁଡ଼ିବା କିମ୍ବା ବିଷକ୍ରିୟା — ତୁରନ୍ତ ଜରୁରୀ ସହାୟତା ନିଅନ୍ତୁ।",
    callAmbulance: "ଆମ୍ବୁଲାନ୍ସ ଡାକନ୍ତୁ (108)", nationalCall: "ଜରୁରୀ କଲ୍ (112)", shareLocation: "ମୋ ଅବସ୍ଥାନ ସେୟାର କରନ୍ତୁ",
    helplinesTitle: "ଜରୁରୀ ହେଲ୍ପଲାଇନ୍", nearbyTitle: "ନିକଟସ୍ଥ ହସ୍ପିଟାଲ୍ ଓ କ୍ଲିନିକ୍",
    nearbySubtitle: "ଆପଣଙ୍କ ନିକଟରେ ଥିବା ହସ୍ପିଟାଲ୍, PHC, କ୍ଲିନିକ୍ ଓ ଔଷଧ ଦୋକାନ — ଦୂରତା ଅନୁସାରେ।",
    searchPlaceholder: "ଗାଁ, ସହର କିମ୍ବା ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ…", search: "ଖୋଜନ୍ତୁ", call: "କଲ୍", useLocation: "ମୋ ଅବସ୍ଥାନ ବ୍ୟବହାର କରନ୍ତୁ",
    locationPrompt: "ନିକଟସ୍ଥ ସେବା ଖୋଜିବାକୁ ଅବସ୍ଥାନ ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା ସହର/ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ।", locating: "ଅବସ୍ଥାନ ନିଆଯାଉଛି…", loadingPlaces: "ନିକଟସ୍ଥ ସ୍ୱାସ୍ଥ୍ୟ ସେବା ଖୋଜାଯାଉଛି…",
    locationReady: "ଅବସ୍ଥାନ ପ୍ରସ୍ତୁତ", locationDenied: "ଅବସ୍ଥାନ ଅନୁମତି ମିଳିଲା ନାହିଁ। ବ୍ରାଉଜର ସେଟିଂ ବଦଳାନ୍ତୁ କିମ୍ବା ସ୍ଥାନ ଖୋଜନ୍ତୁ।",
    locationUnavailable: "ଅବସ୍ଥାନ ମିଳିଲା ନାହିଁ। ନିକଟସ୍ଥ ସହର କିମ୍ବା ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ।",
    searchFailed: "ସେହି ସ୍ଥାନ ମିଳିଲା ନାହିଁ। ନିକଟସ୍ଥ ସହର, ଅଞ୍ଚଳ କିମ୍ବା ହସ୍ପିଟାଲ୍ ନାମ ଦିଅନ୍ତୁ।", placesFailed: "ନିକଟସ୍ଥ ସେବା ଲୋଡ୍ ହେଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ମାନଚିତ୍ର ଖୋଜନ୍ତୁ।",
    noResults: "10 କି.ମି. ମଧ୍ୟରେ ସେବା ମିଳିଲା ନାହିଁ। ନିକଟସ୍ଥ ସହର କିମ୍ବା ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ।",
    all: "ସବୁ", hospitals: "ହସ୍ପିଟାଲ୍", clinics: "PHC / କ୍ଲିନିକ୍", pharmacies: "ଔଷଧ ଦୋକାନ", emergencyOnly: "24×7 / ଜରୁରୀ",
    directions: "ରାସ୍ତା ଦେଖନ୍ତୁ", map: "ମାନଚିତ୍ର", unnamed: "ନାମ ନଥିବା ସେବା", addressMissing: "ଠିକଣା ଉପଲବ୍ଧ ନାହିଁ",
    firstAidTitle: "ପ୍ରାଥମିକ ଚିକିତ୍ସା ନିର୍ଦ୍ଦେଶ", firstAidSubtitle: "ସହାୟତା ଆସିବା ପର୍ଯ୍ୟନ୍ତ ପଦକ୍ଷେପ ଦେଖିବାକୁ ପରିସ୍ଥିତି ବାଛନ୍ତୁ। ଗୁରୁତର ଅବସ୍ଥାରେ 112 କିମ୍ବା 108 କୁ କଲ୍ କରନ୍ତୁ।",
    whenGetHelp: "କେବେ ସହାୟତା ନେବେ", doNot: "ଏହା କରନ୍ତୁ ନାହିଁ", listen: "ଶୁଣନ୍ତୁ", stopListening: "ଶୁଣିବା ବନ୍ଦ କରନ୍ତୁ", explainLanguage: "ମୋ ଭାଷାରେ ବୁଝାନ୍ତୁ",
    listenUnavailable: "ଏହି ବ୍ରାଉଜରରେ ଟେକ୍ସଟ୍-ଟୁ-ସ୍ପିଚ୍ ଉପଲବ୍ଧ ନାହିଁ।", readyLocation: "ନିକଟରେ", locationBased: "ଚୟନିତ ଅବସ୍ଥାନରୁ ଦୂରତା ଅନୁସାରେ ଫଳାଫଳ ସଜାଯାଇଛି।",
    mapPrompt: "ମାନଚିତ୍ର ଦେଖିବାକୁ ଅବସ୍ଥାନ ବ୍ୟବହାର କରନ୍ତୁ କିମ୍ବା ସ୍ଥାନ ଖୋଜନ୍ତୁ।", mapLink: "ମାନଚିତ୍ର ଖୋଲନ୍ତୁ", dataAttribution: "ମାନଚିତ୍ର ଓ ସେବା ସୂଚନା OpenStreetMap ଅବଦାନକାରୀଙ୍କଠାରୁ। ସୂଚନା ଅସମ୍ପୂର୍ଣ୍ଣ ହୋଇପାରେ; ସମ୍ଭବ ହେଲେ ପ୍ରଥମେ କଲ୍ କରନ୍ତୁ।",
    guidanceDisclaimer: "ଏହି ପ୍ରାଥମିକ ଚିକିତ୍ସା ଜରୁରୀ ଡାକ୍ତରୀ ସେବାର ବିକଳ୍ପ ନୁହେଁ। ଜରୁରୀ ସେବାର ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।",
    helplines: [
      { title: "ଜାତୀୟ ଜରୁରୀକାଳୀନ", number: "112", detail: "ପୋଲିସ୍ · ଅଗ୍ନିଶମ · ଆମ୍ବୁଲାନ୍ସ", eyebrow: "ଜରୁରୀ", tone: "blue", icon: "🛡" },
      { title: "ଆମ୍ବୁଲାନ୍ସ", number: "108", detail: "ଓଡ଼ିଶା ଜରୁରୀ ଆମ୍ବୁଲାନ୍ସ", eyebrow: "ଆମ୍ବୁଲାନ୍ସ", tone: "red", icon: "🚑" },
      { title: "ଜନନୀ ଆମ୍ବୁଲାନ୍ସ", number: "102", detail: "ମାତୃ ଓ ଶିଶୁ ପରିବହନ", eyebrow: "ମା ଓ ଶିଶୁ", tone: "pink", icon: "♡" },
      { title: "ପୋଲିସ୍", number: "100", detail: "ପୋଲିସ୍ ସହାୟତା", eyebrow: "ପୋଲିସ୍", tone: "blue", icon: "◉" },
      { title: "ଅଗ୍ନିଶମ ସେବା", number: "101", detail: "ଅଗ୍ନିକାଣ୍ଡ ଓ ଉଦ୍ଧାର", eyebrow: "ଅଗ୍ନିଶମ", tone: "orange", icon: "♨" },
      { title: "ମହିଳା ହେଲ୍ପଲାଇନ୍", number: "181", detail: "ସଙ୍କଟରେ ଥିବା ମହିଳାଙ୍କ ପାଇଁ", eyebrow: "ମହିଳା ସହାୟତା", tone: "purple", icon: "♡" },
      { title: "ଶିଶୁ ହେଲ୍ପଲାଇନ୍", number: "1098", detail: "ସହାୟତା ଆବଶ୍ୟକ ଶିଶୁଙ୍କ ପାଇଁ", eyebrow: "ଶିଶୁ ସହାୟତା", tone: "green", icon: "✚" },
      { title: "ଟେଲି-ମାନସ", number: "14416", detail: "ମାନସିକ ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା", eyebrow: "ମାନସିକ ସ୍ୱାସ୍ଥ୍ୟ", tone: "violet", icon: "♥" },
    ],
  },
};

const firstAidGuides = {
  en: {
    bleeding: { title: "Heavy bleeding", severity: "Critical — act within minutes", when: "Call 112/108 if blood is spurting, bleeding is severe, or it does not stop after firm pressure.", steps: ["Press firmly and continuously on the wound with clean cloth or gauze.", "If blood soaks through, add another cloth on top; do not remove the first one.", "Help the person lie down, keep them warm, and monitor their breathing.", "If an object is embedded, press around it instead of removing it."], dont: ["Do not delay calling for help for severe bleeding.", "Do not remove an embedded object or repeatedly lift the cloth to check the wound."] },
    heart: { title: "Chest pain / heart attack", severity: "Critical — call emergency services now", when: "New or severe chest pressure/pain, shortness of breath, sweating, nausea, or pain spreading to an arm, jaw or back.", steps: ["Call 112/108 and follow the dispatcher’s instructions.", "Stop activity and help the person rest in a comfortable seated position.", "Loosen tight clothing and stay with the person; note when symptoms began.", "If they become unresponsive and are not breathing normally, start CPR and use an AED if available and you are able."], dont: ["Do not let the person drive themselves.", "Do not give food, drink, or medicines unless the dispatcher or a clinician advises it."] },
    stroke: { title: "Stroke (BE-FAST)", severity: "Critical — every minute matters", when: "Sudden face droop, arm weakness, speech trouble, loss of balance, or vision change — even if it improves.", steps: ["Call 112/108 immediately and say you suspect a stroke.", "Note the exact time symptoms started or when the person was last well.", "Keep the person safe and supported; monitor breathing.", "If unconscious but breathing normally, place them on their side if safe to do so."], dont: ["Do not give food, drink, aspirin, or other medication.", "Do not wait to see whether symptoms pass."] },
    choking: { title: "Choking", severity: "Critical if the person cannot breathe, speak or cough", when: "Call emergency services if the person has severe choking, turns blue, or becomes unresponsive.", steps: ["If they can cough strongly or speak, encourage them to keep coughing.", "For an adult or child over 1 year with severe choking, give 5 back blows, then 5 abdominal thrusts; repeat while help is called.", "For an infant under 1 year, give 5 back blows and 5 chest thrusts — never abdominal thrusts.", "If the person becomes unresponsive, lower them safely and begin CPR if trained; follow the dispatcher."], dont: ["Do not put fingers blindly into the mouth.", "Do not use abdominal thrusts on an infant under 1 year."] },
    fracture: { title: "Fracture / broken bone", severity: "Urgent — keep the injured area still", when: "Call 112/108 for a suspected neck/back fracture, an open fracture, severe bleeding, or a limb that is cold or numb.", steps: ["Keep the person and injured part as still as possible.", "Support the limb in the position found, using folded clothing for padding.", "For swelling, place a cold pack wrapped in cloth near the injury.", "Cover an open wound with a clean dressing and seek urgent medical care."], dont: ["Do not straighten the bone or push a protruding bone back in.", "Do not move the person if a head, neck or back injury is suspected unless there is immediate danger."] },
    snake: { title: "Snake bite", severity: "Critical — urgent hospital assessment", when: "Any suspected snake bite needs urgent medical attention, even if symptoms are not yet present.", steps: ["Move away from the snake and call 112/108 for help or safe transport.", "Keep the person calm and still; limit walking and movement.", "Immobilize the bitten limb comfortably and remove rings or tight items before swelling.", "Remember the snake’s appearance only if it is safe; do not try to catch it."], dont: ["Do not cut, suck, wash, ice, burn, or massage the bite.", "Do not apply a tourniquet or tight pressure bandage."] },
    heatstroke: { title: "Heatstroke", severity: "Critical — cool the person quickly", when: "Confusion, collapse, seizures, or very hot skin after heat exposure may be heatstroke.", steps: ["Call 112/108 immediately.", "Move the person to shade or a cooler place and remove excess outer clothing.", "Cool rapidly with cool water, wet cloths and fanning; use cold packs wrapped in cloth at the neck, armpits and groin.", "Stay with them and monitor breathing until help arrives."], dont: ["Do not give anything to drink to a confused, drowsy or unconscious person.", "Do not delay emergency care while trying home remedies."] },
    poisoning: { title: "Poisoning", severity: "Urgent — get professional advice immediately", when: "Suspected swallowing, inhaling, or skin/eye exposure to a poison, chemical or overdose.", steps: ["Call 112/108 or go to an emergency department; follow professional instructions.", "Move away from fumes only if it is safe, and avoid touching the substance yourself.", "Keep the package, label, or a photo of the substance for clinicians.", "If on skin or in eyes, rinse with plenty of running water while arranging help."], dont: ["Do not induce vomiting or give food, drink, or home remedies unless instructed by a professional.", "Do not enter a contaminated area without proper protection."] },
    animal: { title: "Animal bite", severity: "Urgent — wash and seek medical care", when: "Any bite or scratch that breaks the skin needs prompt assessment for rabies and tetanus.", steps: ["Wash and flush the wound with soap and running water for 15 minutes.", "Apply an antiseptic if available and cover loosely with a clean dressing.", "Go to a health facility urgently for rabies prevention and tetanus assessment.", "If bleeding heavily, apply firm pressure with clean cloth and call for help."], dont: ["Do not apply chilli, turmeric, oils, or other home substances.", "Do not wait for symptoms before seeking advice about rabies prevention."] },
    burns: { title: "Burns", severity: "Urgent for large, deep, electrical or chemical burns", when: "Call 112/108 for serious burns, breathing difficulty, facial burns, or burns in a child or vulnerable person.", steps: ["Stop the burning process and cool the burn under cool running water for 20 minutes.", "Remove jewellery and loose clothing near the burn unless stuck to skin.", "Cover with a clean, non-fluffy dressing or cling film laid over the area.", "For chemical exposure, protect yourself and rinse with plenty of water while seeking emergency advice."], dont: ["Do not use ice, butter, toothpaste, creams, or pop blisters.", "Do not pull away clothing stuck to the skin."] },
  },
  hi: {
    bleeding: { title: "बहुत अधिक रक्तस्राव", severity: "गंभीर — तुरंत कदम उठाएँ", when: "खून तेज़ी से बह रहा हो, रक्तस्राव बहुत अधिक हो या दबाव देने पर न रुके तो 112/108 पर कॉल करें।", steps: ["साफ कपड़े या गॉज़ से घाव पर लगातार मज़बूत दबाव दें।", "कपड़ा भीग जाए तो उसे हटाए बिना ऊपर दूसरा कपड़ा रखें।", "व्यक्ति को लिटाएँ, गर्म रखें और साँस पर नज़र रखें।", "घाव में कोई वस्तु फँसी हो तो उसे निकालने के बजाय उसके आसपास दबाव दें।"], dont: ["अधिक रक्तस्राव में मदद बुलाने में देर न करें।", "फँसी हुई वस्तु न निकालें और घाव देखने के लिए कपड़ा बार-बार न हटाएँ।"] },
    heart: { title: "सीने में दर्द / हार्ट अटैक", severity: "गंभीर — तुरंत आपातकालीन सेवा बुलाएँ", when: "सीने में नया या तेज़ दबाव/दर्द, साँस फूलना, पसीना, मतली या बाँह, जबड़े या पीठ में फैलता दर्द।", steps: ["112/108 पर कॉल करें और डिस्पैचर के निर्देश मानें।", "गतिविधि रोकें और व्यक्ति को आराम से बैठाएँ।", "तंग कपड़े ढीले करें, साथ रहें और लक्षण शुरू होने का समय नोट करें।", "व्यक्ति बेहोश हो और सामान्य साँस न ले रहा हो तो प्रशिक्षित होने पर CPR शुरू करें और AED उपलब्ध हो तो उपयोग करें।"], dont: ["व्यक्ति को खुद गाड़ी चलाने न दें।", "डिस्पैचर या डॉक्टर की सलाह के बिना खाना, पानी या दवा न दें।"] },
    stroke: { title: "स्ट्रोक (BE-FAST)", severity: "गंभीर — हर मिनट महत्वपूर्ण है", when: "चेहरा अचानक टेढ़ा होना, बाँह में कमजोरी, बोलने में कठिनाई, संतुलन या दृष्टि में बदलाव — भले ठीक हो जाए।", steps: ["तुरंत 112/108 पर कॉल करें और स्ट्रोक की आशंका बताएँ।", "लक्षण शुरू होने का या आखिरी बार सामान्य होने का समय नोट करें।", "व्यक्ति को सुरक्षित सहारा दें और साँस पर नज़र रखें।", "बेहोश लेकिन सामान्य साँस ले रहा हो तो सुरक्षित होने पर करवट लिटाएँ।"], dont: ["खाना, पानी, एस्पिरिन या अन्य दवा न दें।", "यह देखने के लिए इंतज़ार न करें कि लक्षण अपने आप ठीक होते हैं या नहीं।"] },
    choking: { title: "दम घुटना", severity: "व्यक्ति साँस, बोल या खाँस न सके तो गंभीर", when: "तेज़ दम घुटने, शरीर नीला पड़ने या बेहोशी पर आपातकालीन सेवा बुलाएँ।", steps: ["यदि व्यक्ति ज़ोर से खाँस या बोल सकता है, तो उसे खाँसते रहने के लिए कहें।", "एक वर्ष से बड़े बच्चे या वयस्क को गंभीर दम घुटने पर 5 पीठ पर प्रहार, फिर 5 पेट के धक्के दें; मदद बुलाते हुए दोहराएँ।", "एक वर्ष से छोटे शिशु को 5 पीठ पर प्रहार और 5 छाती के धक्के दें — पेट के धक्के न दें।", "व्यक्ति बेहोश हो जाए तो सुरक्षित नीचे लिटाएँ और प्रशिक्षित होने पर CPR शुरू करें; डिस्पैचर के निर्देश मानें।"], dont: ["बिना देखे मुँह में उँगली न डालें।", "एक वर्ष से छोटे शिशु को पेट के धक्के न दें।"] },
    fracture: { title: "फ्रैक्चर / हड्डी टूटना", severity: "तत्काल — घायल हिस्से को स्थिर रखें", when: "गर्दन/पीठ की चोट, खुला फ्रैक्चर, अधिक रक्तस्राव या ठंडा/सुन्न अंग हो तो 112/108 पर कॉल करें।", steps: ["व्यक्ति और घायल हिस्से को यथासंभव स्थिर रखें।", "अंग को उसी स्थिति में सहारा दें; मोड़े हुए कपड़े से पैडिंग करें।", "सूजन पर कपड़े में लपेटा ठंडा पैक पास रखें।", "खुले घाव को साफ ड्रेसिंग से ढकें और तुरंत चिकित्सा लें।"], dont: ["हड्डी सीधी न करें और बाहर निकली हड्डी को अंदर न धकेलें।", "सिर, गर्दन या पीठ की चोट का शक हो तो तत्काल खतरे के बिना व्यक्ति को न हिलाएँ।"] },
    snake: { title: "साँप का काटना", severity: "गंभीर — तुरंत अस्पताल जाएँ", when: "साँप के काटने की आशंका में लक्षण न होने पर भी तुरंत चिकित्सा ज़रूरी है।", steps: ["साँप से दूर जाएँ और मदद/सुरक्षित परिवहन के लिए 112/108 पर कॉल करें।", "व्यक्ति को शांत और स्थिर रखें; चलना-फिरना कम करें।", "काटे गए अंग को आराम से स्थिर रखें और सूजन से पहले अंगूठी या तंग चीज़ें हटा दें।", "साँप को पकड़ने की कोशिश किए बिना, सुरक्षित हो तो उसका रूप याद रखें।"], dont: ["घाव को काटें, चूसें, धोएँ, बर्फ लगाएँ, जलाएँ या मालिश न करें।", "टूर्निकेट या बहुत कसकर पट्टी न बाँधें।"] },
    heatstroke: { title: "लू लगना / हीटस्ट्रोक", severity: "गंभीर — जल्दी ठंडा करें", when: "गर्मी के बाद भ्रम, गिरना, दौरे या बहुत गर्म त्वचा हीटस्ट्रोक के संकेत हो सकते हैं।", steps: ["तुरंत 112/108 पर कॉल करें।", "व्यक्ति को छाया या ठंडी जगह ले जाएँ और अतिरिक्त कपड़े हटाएँ।", "ठंडे पानी, गीले कपड़े और हवा से जल्दी ठंडा करें; कपड़े में लपेटे ठंडे पैक गर्दन, बगल और जाँघ के पास रखें।", "मदद आने तक साथ रहें और साँस पर नज़र रखें।"], dont: ["भ्रमित, उनींदे या बेहोश व्यक्ति को पीने के लिए कुछ न दें।", "घरेलू उपाय करते हुए आपातकालीन देखभाल में देर न करें।"] },
    poisoning: { title: "ज़हर / विषाक्तता", severity: "तत्काल — तुरंत पेशेवर सलाह लें", when: "ज़हर, रसायन या दवा की अधिक मात्रा निगलने, साँस से जाने या त्वचा/आँख पर लगने की आशंका।", steps: ["112/108 पर कॉल करें या आपातकालीन विभाग जाएँ और विशेषज्ञों के निर्देश मानें।", "धुएँ से दूर जाएँ यदि सुरक्षित हो; पदार्थ को न छुएँ।", "डॉक्टरों के लिए पैकेट, लेबल या पदार्थ की तस्वीर रखें।", "त्वचा या आँख पर लगा हो तो मदद की व्यवस्था करते हुए खूब बहते पानी से धोएँ।"], dont: ["विशेषज्ञ के निर्देश बिना उल्टी न कराएँ और खाना, पानी या घरेलू उपाय न दें।", "सुरक्षा उपकरण के बिना दूषित जगह में प्रवेश न करें।"] },
    animal: { title: "जानवर का काटना", severity: "तत्काल — घाव धोएँ और इलाज लें", when: "त्वचा टूटने वाला कोई भी काटना या खरोंच रेबीज़ और टिटनेस जाँच के लिए तुरंत दिखाएँ।", steps: ["घाव को साबुन और बहते पानी से 15 मिनट धोएँ।", "उपलब्ध हो तो एंटीसेप्टिक लगाकर साफ ड्रेसिंग ढीली बाँधें।", "रेबीज़ से बचाव और टिटनेस के लिए तुरंत स्वास्थ्य केंद्र जाएँ।", "बहुत रक्तस्राव हो तो साफ कपड़े से दबाव दें और मदद बुलाएँ।"], dont: ["मिर्च, हल्दी, तेल या घरेलू पदार्थ न लगाएँ।", "रेबीज़ से बचाव की सलाह लेने के लिए लक्षण आने का इंतज़ार न करें।"] },
    burns: { title: "जलना", severity: "बड़े, गहरे, बिजली या रसायन के जलने पर तत्काल मदद", when: "गंभीर जलन, साँस की कठिनाई, चेहरे पर जलन या बच्चे/कमज़ोर व्यक्ति के जलने पर 112/108 बुलाएँ।", steps: ["जलने की प्रक्रिया रोकें और 20 मिनट तक ठंडे बहते पानी से ठंडा करें।", "जली त्वचा से चिपके कपड़े हटाए बिना आसपास के गहने और ढीले कपड़े हटाएँ।", "साफ, रोएँ-रहित ड्रेसिंग या क्लिंग फिल्म को ऊपर से रखें।", "रसायन लगा हो तो खुद को सुरक्षित रखते हुए बहुत पानी से धोएँ और चिकित्सा सलाह लें।"], dont: ["बर्फ, मक्खन, टूथपेस्ट या क्रीम न लगाएँ; छाले न फोड़ें।", "त्वचा से चिपके कपड़े न खींचें।"] },
  },
  od: {
    bleeding: { title: "ଅଧିକ ରକ୍ତସ୍ରାବ", severity: "ଗୁରୁତର — ତୁରନ୍ତ ପଦକ୍ଷେପ ନିଅନ୍ତୁ", when: "ରକ୍ତ ଫୁଆରା ଭଳି ବାହାରୁଥିଲେ, ଅଧିକ ରକ୍ତସ୍ରାବ ହେଲେ କିମ୍ବା ଚାପ ଦେଲେ ନ ରହିଲେ 112/108 କୁ କଲ୍ କରନ୍ତୁ।", steps: ["ସଫା କପଡ଼ା କିମ୍ବା ଗଜ୍‌ରେ ଘା’ ଉପରେ ଲଗାତାର ଚାପ ଦିଅନ୍ତୁ।", "କପଡ଼ା ଭିଜିଗଲେ ପ୍ରଥମଟି ନ ହଟାଇ ତା’ ଉପରେ ଆଉ ଏକ କପଡ଼ା ରଖନ୍ତୁ।", "ବ୍ୟକ୍ତିଙ୍କୁ ଶୁଆନ୍ତୁ, ଉଷ୍ଣ ରଖନ୍ତୁ ଏବଂ ଶ୍ୱାସ ଦେଖନ୍ତୁ।", "ଘା’ରେ କିଛି ଅଟକିଥିଲେ ତାହା ବାହାର ନକରି ଚାରିପାଖରେ ଚାପ ଦିଅନ୍ତୁ।"], dont: ["ଅଧିକ ରକ୍ତସ୍ରାବରେ ସହାୟତା ଡାକିବାରେ ବିଳମ୍ବ କରନ୍ତୁ ନାହିଁ।", "ଅଟକିଥିବା ବସ୍ତୁ କାଢ଼ନ୍ତୁ ନାହିଁ କିମ୍ବା ଘା’ ଦେଖିବାକୁ ବାରମ୍ବାର କପଡ଼ା ହଟାନ୍ତୁ ନାହିଁ।"] },
    heart: { title: "ଛାତି ଯନ୍ତ୍ରଣା / ହୃଦ୍‌ଘାତ", severity: "ଗୁରୁତର — ତୁରନ୍ତ ଜରୁରୀ ସେବାକୁ କଲ୍ କରନ୍ତୁ", when: "ଛାତିରେ ନୂଆ କିମ୍ବା ତୀବ୍ର ଚାପ/ଯନ୍ତ୍ରଣା, ଶ୍ୱାସକଷ୍ଟ, ଝାଳ, ବାନ୍ତି ଭାବ କିମ୍ବା ବାହୁ/ଜହ୍ନ/ପିଠିକୁ ଯନ୍ତ୍ରଣା ବ୍ୟାପିବା।", steps: ["112/108 କୁ କଲ୍ କରି ଅପରେଟରଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।", "କାମ ବନ୍ଦ କରାଇ ବ୍ୟକ୍ତିଙ୍କୁ ଆରାମରେ ବସାନ୍ତୁ।", "ଟାଇଟ୍ ପୋଷାକ ଢିଲା କରନ୍ତୁ, ପାଖରେ ରୁହନ୍ତୁ ଏବଂ ଲକ୍ଷଣ ଆରମ୍ଭ ସମୟ ଲେଖନ୍ତୁ।", "ବ୍ୟକ୍ତି ଅଚେତ ଏବଂ ସାଧାରଣ ଭାବେ ଶ୍ୱାସ ନେଉନଥିଲେ, ଜାଣିଥିଲେ CPR ଆରମ୍ଭ କରନ୍ତୁ ଓ AED ଥିଲେ ବ୍ୟବହାର କରନ୍ତୁ।"], dont: ["ବ୍ୟକ୍ତିଙ୍କୁ ନିଜେ ଗାଡ଼ି ଚଳାଇବାକୁ ଦିଅନ୍ତୁ ନାହିଁ।", "ଅପରେଟର କିମ୍ବା ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ବିନା ଖାଦ୍ୟ, ପାଣି କିମ୍ବା ଔଷଧ ଦିଅନ୍ତୁ ନାହିଁ।"] },
    stroke: { title: "ଷ୍ଟ୍ରୋକ୍ (BE-FAST)", severity: "ଗୁରୁତର — ପ୍ରତି ମିନିଟ୍ ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ", when: "ହଠାତ୍ ମୁହଁ ବଙ୍କା ହେବା, ବାହୁ ଦୁର୍ବଳତା, କଥା କହିବାରେ ଅସୁବିଧା, ସନ୍ତୁଳନ କିମ୍ବା ଦୃଷ୍ଟି ପରିବର୍ତ୍ତନ।", steps: ["ତୁରନ୍ତ 112/108 କୁ କଲ୍ କରି ଷ୍ଟ୍ରୋକ୍ ଆଶଙ୍କା କୁହନ୍ତୁ।", "ଲକ୍ଷଣ ଆରମ୍ଭ ହେବା କିମ୍ବା ଶେଷଥର ସାଧାରଣ ଥିବା ସମୟ ଲେଖନ୍ତୁ।", "ବ୍ୟକ୍ତିଙ୍କୁ ସୁରକ୍ଷିତ ସହାୟତା ଦିଅନ୍ତୁ ଓ ଶ୍ୱାସ ଦେଖନ୍ତୁ।", "ଅଚେତ କିନ୍ତୁ ସାଧାରଣ ଶ୍ୱାସ ନେଉଥିଲେ ଏବଂ ସୁରକ୍ଷିତ ହେଲେ ପାର୍ଶ୍ୱରେ ଶୁଆନ୍ତୁ।"], dont: ["ଖାଦ୍ୟ, ପାଣି, ଆସ୍ପିରିନ୍ କିମ୍ବା ଅନ୍ୟ ଔଷଧ ଦିଅନ୍ତୁ ନାହିଁ।", "ଲକ୍ଷଣ ନିଜେ ଭଲ ହେବ କି ନାହିଁ ବୋଲି ଅପେକ୍ଷା କରନ୍ତୁ ନାହିଁ।"] },
    choking: { title: "ଶ୍ୱାସରୋଧ", severity: "ବ୍ୟକ୍ତି ଶ୍ୱାସ, କଥା କିମ୍ବା କାଶି ପାରୁନଥିଲେ ଗୁରୁତର", when: "ଗୁରୁତର ଶ୍ୱାସରୋଧ, ଶରୀର ନୀଳ ହେବା କିମ୍ବା ଅଚେତ ହେଲେ ଜରୁରୀ ସେବାକୁ କଲ୍ କରନ୍ତୁ।", steps: ["ଜୋରରେ କାଶି କିମ୍ବା କଥା କହିପାରିଲେ କାଶି ଜାରି ରଖିବାକୁ କୁହନ୍ତୁ।", "1 ବର୍ଷରୁ ବଡ଼ ଶିଶୁ କିମ୍ବା ବୟସ୍କଙ୍କୁ 5 ଥର ପିଠିରେ ଆଘାତ, ପରେ 5 ଥର ପେଟରେ ଧକ୍କା ଦିଅନ୍ତୁ; ସହାୟତା ଡାକି ଏହା ପୁନରାବୃତ୍ତି କରନ୍ତୁ।", "1 ବର୍ଷରୁ କମ୍ ଶିଶୁକୁ 5 ଥର ପିଠିରେ ଆଘାତ ଓ 5 ଥର ଛାତିରେ ଧକ୍କା ଦିଅନ୍ତୁ — ପେଟରେ ଧକ୍କା ନୁହେଁ।", "ଅଚେତ ହେଲେ ସୁରକ୍ଷିତ ଭାବେ ତଳେ ଶୁଆଇ ତାଲିମ ଥିଲେ CPR ଆରମ୍ଭ କରନ୍ତୁ; ଅପରେଟରଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।"], dont: ["ନ ଦେଖି ମୁହଁ ଭିତରେ ଆଙ୍ଗୁଠି ଦିଅନ୍ତୁ ନାହିଁ।", "1 ବର୍ଷରୁ କମ୍ ଶିଶୁକୁ ପେଟରେ ଧକ୍କା ଦିଅନ୍ତୁ ନାହିଁ।"] },
    fracture: { title: "ହାଡ଼ ଭାଙ୍ଗିବା", severity: "ତୁରନ୍ତ — ଆହତ ଅଂଶକୁ ସ୍ଥିର ରଖନ୍ତୁ", when: "ଗଳା/ପିଠି ଆଘାତ, ଖୋଲା ଫ୍ରାକ୍ଚର୍, ଅଧିକ ରକ୍ତସ୍ରାବ କିମ୍ବା ଅଙ୍ଗ ଥଣ୍ଡା/ସୁନ୍ନ ହେଲେ 112/108 କୁ କଲ୍ କରନ୍ତୁ।", steps: ["ବ୍ୟକ୍ତି ଏବଂ ଆହତ ଅଂଶକୁ ସମ୍ଭବ ହେଲେ ସ୍ଥିର ରଖନ୍ତୁ।", "ଅଙ୍ଗକୁ ଯେଉଁ ଅବସ୍ଥାରେ ଅଛି ସେହି ଅବସ୍ଥାରେ ସହାରା ଦିଅନ୍ତୁ।", "ଫୁଲା ପାଇଁ କପଡ଼ାରେ ମୋଡ଼ା ଥଣ୍ଡା ପ୍ୟାକ୍ ନିକଟରେ ରଖନ୍ତୁ।", "ଖୋଲା ଘା’କୁ ସଫା ଡ୍ରେସିଂରେ ଢାକି ତୁରନ୍ତ ଚିକିତ୍ସା ନିଅନ୍ତୁ।"], dont: ["ହାଡ଼ ସିଧା କରନ୍ତୁ ନାହିଁ କିମ୍ବା ବାହାରିଥିବା ହାଡ଼କୁ ଭିତରକୁ ଠେଲନ୍ତୁ ନାହିଁ।", "ମୁଣ୍ଡ, ଗଳା କିମ୍ବା ପିଠି ଆଘାତ ଆଶଙ୍କା ଥିଲେ ତୁରନ୍ତ ବିପଦ ନ ଥିଲେ ବ୍ୟକ୍ତିଙ୍କୁ ହଲାନ୍ତୁ ନାହିଁ।"] },
    snake: { title: "ସାପ କାମୁଡ଼ିବା", severity: "ଗୁରୁତର — ତୁରନ୍ତ ହସ୍ପିଟାଲ୍ ଯାଆନ୍ତୁ", when: "ସାପ କାମୁଡ଼ିଥିବା ଆଶଙ୍କା ହେଲେ ଲକ୍ଷଣ ନ ଥିଲେ ମଧ୍ୟ ତୁରନ୍ତ ଡାକ୍ତରୀ ସହାୟତା ଦରକାର।", steps: ["ସାପଠାରୁ ଦୂରକୁ ଯାଇ ସହାୟତା/ସୁରକ୍ଷିତ ଯାତାୟାତ ପାଇଁ 112/108 କୁ କଲ୍ କରନ୍ତୁ।", "ବ୍ୟକ୍ତିଙ୍କୁ ଶାନ୍ତ ଏବଂ ସ୍ଥିର ରଖନ୍ତୁ; ଚାଲିବା ଓ ଗତି କମ୍ କରନ୍ତୁ।", "କାମୁଡ଼ା ଅଙ୍ଗକୁ ସ୍ଥିର ରଖନ୍ତୁ ଏବଂ ଫୁଲିବା ପୂର୍ବରୁ ଅଙ୍ଗୁଠି/ଟାଇଟ୍ ଜିନିଷ କାଢ଼ନ୍ତୁ।", "ସୁରକ୍ଷିତ ହେଲେ ସାପର ରୂପ ମନେ ରଖନ୍ତୁ; ଧରିବାକୁ ଚେଷ୍ଟା କରନ୍ତୁ ନାହିଁ।"], dont: ["ଘା’ କାଟନ୍ତୁ, ଚୁଷନ୍ତୁ, ଧୁଅନ୍ତୁ, ବରଫ ଲଗାନ୍ତୁ, ପୋଡ଼ନ୍ତୁ କିମ୍ବା ମାଲିସ୍ କରନ୍ତୁ ନାହିଁ।", "ଟୁର୍ନିକେଟ୍ କିମ୍ବା ବହୁତ ଜୋରରେ ପଟି ବାନ୍ଧନ୍ତୁ ନାହିଁ।"] },
    heatstroke: { title: "ହିଟ୍‌ଷ୍ଟ୍ରୋକ୍", severity: "ଗୁରୁତର — ଶରୀରକୁ ଶୀଘ୍ର ଥଣ୍ଡା କରନ୍ତୁ", when: "ଗରମରେ ରହିବା ପରେ ଦ୍ୱନ୍ଦ୍ୱ, ଢଳିପଡ଼ିବା, ଖିଚୁଣି କିମ୍ବା ଅତ୍ୟଧିକ ଗରମ ଚର୍ମ ହିଟ୍‌ଷ୍ଟ୍ରୋକ୍ ହୋଇପାରେ।", steps: ["ତୁରନ୍ତ 112/108 କୁ କଲ୍ କରନ୍ତୁ।", "ବ୍ୟକ୍ତିଙ୍କୁ ଛାୟା କିମ୍ବା ଥଣ୍ଡା ସ୍ଥାନକୁ ନେଇ ଅତିରିକ୍ତ ପୋଷାକ କାଢ଼ନ୍ତୁ।", "ଥଣ୍ଡା ପାଣି, ଭିଜା କପଡ଼ା ଓ ପବନ ଦେଇ ଶୀଘ୍ର ଥଣ୍ଡା କରନ୍ତୁ।", "ସହାୟତା ଆସିବା ପର୍ଯ୍ୟନ୍ତ ପାଖରେ ରୁହନ୍ତୁ ଓ ଶ୍ୱାସ ନଜରରେ ରଖନ୍ତୁ।"], dont: ["ଦ୍ୱନ୍ଦ୍ୱରେ, ତନ୍ଦ୍ରାରେ କିମ୍ବା ଅଚେତ ବ୍ୟକ୍ତିଙ୍କୁ ପିଇବାକୁ କିଛି ଦିଅନ୍ତୁ ନାହିଁ।", "ଘରୋଇ ଉପଚାର କରି ଜରୁରୀ ଚିକିତ୍ସାରେ ବିଳମ୍ବ କରନ୍ତୁ ନାହିଁ।"] },
    poisoning: { title: "ବିଷକ୍ରିୟା", severity: "ତୁରନ୍ତ — ବିଶେଷଜ୍ଞ ପରାମର୍ଶ ନିଅନ୍ତୁ", when: "ବିଷ, ରାସାୟନିକ ପଦାର୍ଥ କିମ୍ବା ଅଧିକ ଔଷଧ ଗିଳିବା, ଶ୍ୱାସରେ ନେବା କିମ୍ବା ଚର୍ମ/ଆଖିରେ ଲାଗିବା ଆଶଙ୍କା।", steps: ["112/108 କୁ କଲ୍ କରନ୍ତୁ କିମ୍ବା ଜରୁରୀ ବିଭାଗକୁ ଯାଇ ବିଶେଷଜ୍ଞଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।", "ସୁରକ୍ଷିତ ହେଲେ ଧୂଆଁଠାରୁ ଦୂରକୁ ଯାଆନ୍ତୁ; ପଦାର୍ଥକୁ ଛୁଅନ୍ତୁ ନାହିଁ।", "ଡାକ୍ତରଙ୍କ ପାଇଁ ପ୍ୟାକେଟ୍, ଲେବଲ୍ କିମ୍ବା ଫଟୋ ରଖନ୍ତୁ।", "ଚର୍ମ କିମ୍ବା ଆଖିରେ ଲାଗିଲେ ସହାୟତା ବ୍ୟବସ୍ଥା କରୁଥିବାବେଳେ ପ୍ରଚୁର ପାଣିରେ ଧୁଅନ୍ତୁ।"], dont: ["ବିଶେଷଜ୍ଞ ନ କହିଲେ ବାନ୍ତି କରାନ୍ତୁ ନାହିଁ କିମ୍ବା ଖାଦ୍ୟ/ପାଣି/ଘରୋଇ ଔଷଧ ଦିଅନ୍ତୁ ନାହିଁ।", "ଯଥାଯଥ ସୁରକ୍ଷା ବିନା ଦୂଷିତ ସ୍ଥାନକୁ ପ୍ରବେଶ କରନ୍ତୁ ନାହିଁ।"] },
    animal: { title: "ପଶୁ କାମୁଡ଼ିବା", severity: "ତୁରନ୍ତ — ଧୋଇ ଚିକିତ୍ସା ନିଅନ୍ତୁ", when: "ଚର୍ମ ଫାଟିଥିବା ଯେକୌଣସି କାମୁଡ଼ା/ଖରୋଚ୍ଚ ପାଇଁ ରେବିଜ୍ ଓ ଟିଟାନସ୍ ଯାଞ୍ଚ ଦରକାର।", steps: ["ଘା’କୁ ସାବୁନ ଓ ପ୍ରବାହିତ ପାଣିରେ 15 ମିନିଟ୍ ଧୁଅନ୍ତୁ।", "ଉପଲବ୍ଧ ଥିଲେ ଆଣ୍ଟିସେପ୍ଟିକ୍ ଲଗାଇ ସଫା ଡ୍ରେସିଂ ଢିଲା ଭାବେ ରଖନ୍ତୁ।", "ରେବିଜ୍ ପ୍ରତିରୋଧ ଓ ଟିଟାନସ୍ ପାଇଁ ତୁରନ୍ତ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ରକୁ ଯାଆନ୍ତୁ।", "ଅଧିକ ରକ୍ତସ୍ରାବ ହେଲେ ସଫା କପଡ଼ାରେ ଚାପ ଦିଅନ୍ତୁ ଓ ସହାୟତା ଡାକନ୍ତୁ।"], dont: ["ଲଙ୍କା, ହଳଦୀ, ତେଲ କିମ୍ବା ଘରୋଇ ପଦାର୍ଥ ଲଗାନ୍ତୁ ନାହିଁ।", "ରେବିଜ୍ ପରାମର୍ଶ ନେବାକୁ ଲକ୍ଷଣ ଆସିବା ପର୍ଯ୍ୟନ୍ତ ଅପେକ୍ଷା କରନ୍ତୁ ନାହିଁ।"] },
    burns: { title: "ପୋଡ଼ିଯିବା", severity: "ବଡ଼, ଗଭୀର, ବିଦ୍ୟୁତ୍ କିମ୍ବା ରାସାୟନିକ ପୋଡ଼ାରେ ଜରୁରୀ ସହାୟତା", when: "ଗୁରୁତର ପୋଡ଼ା, ଶ୍ୱାସକଷ୍ଟ, ମୁହଁରେ ପୋଡ଼ା କିମ୍ବା ଶିଶୁ/ଅସୁରକ୍ଷିତ ବ୍ୟକ୍ତିଙ୍କୁ ପୋଡ଼ିଲେ 112/108 କୁ କଲ୍ କରନ୍ତୁ।", steps: ["ପୋଡ଼ିବାର କାରଣ ବନ୍ଦ କରି 20 ମିନିଟ୍ ଥଣ୍ଡା ପ୍ରବାହିତ ପାଣିରେ ଥଣ୍ଡା କରନ୍ତୁ।", "ଚର୍ମରେ ଲାଗିନଥିବା ଗହଣା ଓ ଢିଲା ପୋଷାକ କାଢ଼ନ୍ତୁ।", "ସଫା, ଲୋମ ନଥିବା ଡ୍ରେସିଂ କିମ୍ବା କ୍ଲିଙ୍ଗ୍ ଫିଲ୍ମ ଉପରେ ରଖନ୍ତୁ।", "ରାସାୟନିକ ପଦାର୍ଥ ଲାଗିଲେ ନିଜକୁ ସୁରକ୍ଷିତ ରଖି ପ୍ରଚୁର ପାଣିରେ ଧୋଇ ଡାକ୍ତରୀ ପରାମର୍ଶ ନିଅନ୍ତୁ।"], dont: ["ବରଫ, ଲହୁଣୀ, ଟୁଥପେଷ୍ଟ କିମ୍ବା କ୍ରିମ୍ ଲଗାନ୍ତୁ ନାହିଁ; ଫୋଟକା ଫୁଟାନ୍ତୁ ନାହିଁ।", "ଚର୍ମରେ ଲାଗିଥିବା ପୋଷାକ ଟାଣି କାଢ଼ନ୍ତୁ ନାହିଁ।"] },
  },
};

function emergencyDistanceKm(lat1, lon1, lat2, lon2) {
  const radians = (value) => (value * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function emergencyDistanceLabel(distanceKm) {
  return distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;
}

function emergencyPlaceCategory(tags = {}) {
  const value = tags.amenity || tags.healthcare || "";
  if (value === "hospital") return "hospital";
  if (value === "pharmacy") return "pharmacy";
  return "clinic";
}

function ChatWorkspace({ patient, language, onLanguageChange, onLogout }) {
  const ui = workspaceCopy[language] || workspaceCopy.en;
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [openConversationMenuId, setOpenConversationMenuId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [activeTab, setActiveTab] = useState("chat");
  const [darkMode, setDarkMode] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("ahea-theme") === "dark");
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [documentDetails, setDocumentDetails] = useState(null);
  const [loadingDocumentDetails, setLoadingDocumentDetails] = useState(false);
  const hasProcessingDocuments = documents.some((item) => ["pending", "processing"].includes(item.processingStatus));
  const [activeAttachments, setActiveAttachments] = useState([]);
  const [localUploadItems, setLocalUploadItems] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [transcribing, setTranscribing] = useState(false);
  const [reminders, setReminders] = useState([]);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [reminderDraft, setReminderDraft] = useState(() => createReminderDraft());
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState(null);
  const [selectedPrescriptionMedicine, setSelectedPrescriptionMedicine] = useState("");
  const [reminderDayOffset, setReminderDayOffset] = useState(0);
  const [savingReminder, setSavingReminder] = useState(false);
  const [duePopup, setDuePopup] = useState(null);
  const [notificationPermission, setNotificationPermission] = useState(() => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default"));
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const notifiedClientCacheRef = useRef(new Set());
  const [customTimeInput, setCustomTimeInput] = useState("12:00");
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [statusNotice, setStatusNotice] = useState("");
  const [emergencyLocation, setEmergencyLocation] = useState(null);
  const [emergencyLocationStatus, setEmergencyLocationStatus] = useState("idle");
  const [emergencySearch, setEmergencySearch] = useState("");
  const [emergencyPlaces, setEmergencyPlaces] = useState([]);
  const [emergencyPlacesLoading, setEmergencyPlacesLoading] = useState(false);
  const [emergencyPlacesError, setEmergencyPlacesError] = useState("");
  const [emergencyFilter, setEmergencyFilter] = useState("all");
  const emergencyMapElementRef = useRef(null);
  const emergencyLeafletMapRef = useRef(null);
  const emergencyLeafletMarkersRef = useRef(null);
  const emergencyPlacesCacheRef = useRef(new Map());
  const [selectedFirstAid, setSelectedFirstAid] = useState("bleeding");
  const [emergencySpeaking, setEmergencySpeaking] = useState(false);
  const [emergencyGuidanceNotice, setEmergencyGuidanceNotice] = useState("");
  const messagesEndRef = useRef(null);
  const chatConversationScrollRef = useRef(null);
  const composerRef = useRef(null);
  const chatFileInputRef = useRef(null);
  const docsFileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const audioPlaybackRef = useRef(null);
  const recorderChunksRef = useRef([]);
  const recordingStreamRef = useRef(null);
  const recordingTimeoutRef = useRef(null);
  const playbackRequestRef = useRef(0);

  useEffect(() => {
    window.localStorage.setItem("ahea-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  useEffect(() => {
    if (openConversationMenuId == null) return undefined;
    const closeMenuOnOutsideClick = (event) => {
      if (!event.target.closest?.(".chat-history-menu-wrap")) {
        setOpenConversationMenuId(null);
      }
    };
    document.addEventListener("pointerdown", closeMenuOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeMenuOnOutsideClick);
  }, [openConversationMenuId]);

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      try {
        const result = await apiRequest("/chat/conversations");
        if (cancelled) return;
        const existing = result.conversations || [];
        setConversations(existing);
        if (existing.length > 0) {
          setLoadingMessages(true);
          setActiveConversationId(existing[0].id);
        }
      } catch (error) {
        if (!cancelled) setChatError(error.message || workspaceCopy.en.loadError);
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }
    loadHistory();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (activeConversationId == null) return undefined;
    let cancelled = false;
    apiRequest(`/chat/conversations/${activeConversationId}/messages`)
      .then((result) => { if (!cancelled) setMessages(result.messages || []); })
      .catch((error) => {
        if (!cancelled) {
          setMessages([]);
          setChatError(error.message || workspaceCopy.en.loadError);
        }
      })
      .finally(() => { if (!cancelled) setLoadingMessages(false); });
    return () => { cancelled = true; };
  }, [activeConversationId]);

  const scrollToBottom = useCallback((smooth = false) => {
    const doScroll = () => {
      if (chatConversationScrollRef.current) {
        chatConversationScrollRef.current.scrollTop = chatConversationScrollRef.current.scrollHeight;
      }
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
      }
    };
    doScroll();
    requestAnimationFrame(doScroll);
    setTimeout(doScroll, 40);
    setTimeout(doScroll, 120);
  }, []);

  useEffect(() => {
    if (activeTab === "chat") {
      scrollToBottom(false);
    }
  }, [activeTab, scrollToBottom]);

  useEffect(() => {
    if (activeTab === "chat") {
      scrollToBottom(true);
    }
  }, [activeTab, messages, loadingMessages, sending, localUploadItems.length, documents.length, activeAttachments.length, scrollToBottom]);

  useEffect(() => {
    if (!["documents", "reminders"].includes(activeTab)) return;
    let cancelled = false;
    apiRequest("/documents")
      .then(async (result) => {
        const listedDocuments = result.documents || [];
        if (cancelled) return;
        setDocuments(listedDocuments);

        // The list endpoint intentionally omits extractedText. Fetch each processed document's
        // detail so reminders can use prescriptions uploaded in any earlier chat.
        if (activeTab === "reminders") {
          const processedDocuments = listedDocuments.filter((item) =>
            item.processingStatus === "completed" && item.hasExtractedText,
          );
          const detailedDocuments = await Promise.all(processedDocuments.map(async (item) => {
            try {
              const detailResult = await apiRequest(`/documents/${item.id}`);
              return { ...item, ...(detailResult.document || {}) };
            } catch {
              return item;
            }
          }));
          if (cancelled) return;
          const detailById = new Map(detailedDocuments.map((item) => [String(item.id), item]));
          setDocuments(listedDocuments.map((item) => detailById.get(String(item.id)) || item));
        }
      })
      .catch((error) => { if (!cancelled) setChatError(error.message || workspaceCopy.en.loadError); })
      .finally(() => { if (!cancelled) setLoadingDocuments(false); });
    return () => { cancelled = true; };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "chat") return undefined;
    let cancelled = false;
    apiRequest("/documents")
      .then((result) => { if (!cancelled) setDocuments(result.documents || []); })
      .catch(() => { /* Chat can still be used if document history is temporarily unavailable. */ });
    return () => { cancelled = true; };
  }, [activeTab, activeConversationId]);

  useEffect(() => {
    if (!hasProcessingDocuments) return undefined;
    let cancelled = false;
    const pollProcessingDocuments = async () => {
      try {
        const result = await apiRequest("/documents");
        if (cancelled) return;
        const latestDocuments = result.documents || [];
        const byId = new Map(latestDocuments.map((item) => [item.id, item]));
        setDocuments(latestDocuments);
        setActiveAttachments((current) => current.map((item) => ({ ...item, ...(byId.get(item.id) || {}) })));
      } catch (error) {
        if (!cancelled) setChatError(error.message || workspaceCopy.en.loadError);
      }
    };
    const timer = window.setInterval(pollProcessingDocuments, 2200);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [hasProcessingDocuments]);

  useEffect(() => {
    if (!documentDetails?.id || !["pending", "processing"].includes(documentDetails.processingStatus)) return undefined;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const result = await apiRequest(`/documents/${documentDetails.id}`);
        if (!cancelled && result.document) setDocumentDetails(result.document);
      } catch {
        // Keep the current detail view visible; the normal document list surfaces status/errors.
      }
    }, 2200);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [documentDetails?.id, documentDetails?.processingStatus]);

  const triggerDueAlert = useCallback((data) => {
    const reminderId = data.id || data.reminder?.id;
    const cacheKey = data.snoozeKey
      ? `${reminderId}_${data.date}_${data.time}_snooze_${data.snoozeKey}`
      : `${reminderId}_${data.date}_${data.time}`;
    if (notifiedClientCacheRef.current.has(cacheKey)) return;
    notifiedClientCacheRef.current.add(cacheKey);

    playReminderChime();
    setDuePopup({
      reminder: data.reminder || { id: reminderId, title: data.title },
      id: reminderId,
      title: data.title || data.reminder?.title || "Medicine reminder",
      dosage: data.dosage || data.reminder?.dosage || "",
      time: data.time,
      date: data.date,
    });

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        const notif = new Notification(`TIME TO TAKE YOUR MEDICINE · ${formatReminderTime(data.time, language)}`, {
          body: `${data.title || data.reminder?.title || "Medication"} — ${data.dosage || data.reminder?.dosage || "Scheduled medication"}`,
          icon: "/favicon.svg",
        });
        notif.onclick = () => {
          window.focus();
          setActiveTab("reminders");
        };
      } catch (err) {
        console.warn("Notification error:", err);
      }
    }
  }, [language]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Client-side dual-defense watcher: checks if any reminder is due right now
  useEffect(() => {
    if (!reminders || !reminders.length) return;
    const today = reminderLocalDate(currentTime);
    const hours = String(currentTime.getHours()).padStart(2, "0");
    const minutes = String(currentTime.getMinutes()).padStart(2, "0");
    const currentTimeStr = `${hours}:${minutes}`;
    const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][currentTime.getDay()];

    for (const reminder of reminders) {
      if (reminder.completed || !isReminderEnabled(reminder)) continue;
      const metadata = parseReminderNotes(reminder.notes);
      const startDate = metadata.startDate || String(reminder.dueAt || "").slice(0, 10);
      if (today < startDate) continue;
      if (metadata.endDate && today > metadata.endDate) continue;

      if (metadata.repeatMode === "once" && today !== startDate) continue;
      if (metadata.repeatMode === "specific") {
        if (!Array.isArray(metadata.specificDays) || !metadata.specificDays.includes(weekday)) continue;
      }

      const times = reminderTimes(reminder);
      if (metadata.snoozeUntil) {
        const snoozeDateObj = new Date(metadata.snoozeUntil);
        if (snoozeDateObj > currentTime) continue;

        const snoozeDiffMs = currentTime.getTime() - snoozeDateObj.getTime();
        if (snoozeDiffMs >= 0 && snoozeDiffMs <= 2 * 60 * 1000) {
          const targetTime = metadata.snoozedTime || times[0] || currentTimeStr;
          const targetDate = metadata.snoozedDate || today;
          const isLogged = (reminder.logs || []).some(
            (l) => l.scheduledDate === targetDate && l.scheduledTime === targetTime && (l.status === "taken" || l.status === "skipped")
          );
          if (!isLogged) {
            triggerDueAlert({
              reminder,
              id: reminder.id,
              title: reminder.title,
              dosage: metadata.dosage || metadata.userNotes || "",
              time: targetTime,
              date: targetDate,
              snoozeKey: metadata.snoozeUntil,
            });
          }
        }
        continue;
      }

      for (const time of times) {
        const [th, tm] = time.split(":").map(Number);
        const diffMins = (currentTime.getHours() * 60 + currentTime.getMinutes()) - (th * 60 + tm);
        if (diffMins >= 0 && diffMins <= 2) {
          const cacheKey = `${reminder.id}_${today}_${time}`;
          if (notifiedClientCacheRef.current.has(cacheKey)) continue;

          const isLogged = (reminder.logs || []).some(
            (l) => l.scheduledDate === today && l.scheduledTime === time && (l.status === "taken" || l.status === "skipped")
          );
          if (isLogged) continue;

          triggerDueAlert({
            reminder,
            id: reminder.id,
            title: reminder.title,
            dosage: metadata.dosage || metadata.userNotes || "",
            time,
            date: today,
          });
        }
      }
    }
  }, [currentTime, reminders, triggerDueAlert]);

  useEffect(() => {
    if (!patient?.id) return;
    loadReminders();
  }, [patient?.id]);

  useEffect(() => {
    if (activeTab === "reminders") {
      loadReminders();
    }
  }, [activeTab]);

  useEffect(() => {
    if (!patient?.id) return;
    let ws = null;
    let pingInterval = null;
    let reconnectTimeout = null;
    let isDisposed = false;

    async function connectWs() {
      if (isDisposed) return;
      try {
        const ticket = await getReminderAuthTicket();
        if (isDisposed) return;
        ws = new WebSocket(`${REMINDERS_WS}?ticket=${encodeURIComponent(ticket)}`);
        ws.onopen = () => {
          console.log("[Reminders WS] Connected");
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "PING" }));
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "REMINDER_CREATED") {
              setReminders((current) => {
                const exists = current.some((r) => r.id === data.reminder.id);
                return exists ? current.map((r) => r.id === data.reminder.id ? data.reminder : r) : [data.reminder, ...current];
              });
            } else if (data.type === "REMINDER_UPDATED" || data.type === "REMINDER_TAKEN" || data.type === "REMINDER_SKIPPED" || data.type === "REMINDER_UNDO" || data.type === "REMINDER_SNOOZED") {
              setReminders((current) => current.map((r) => r.id === data.reminder.id ? data.reminder : r));
            } else if (data.type === "REMINDER_DELETED") {
              setReminders((current) => current.filter((r) => r.id !== data.reminderId));
            } else if (data.type === "REMINDER_DUE") {
              if (data.reminder?.id) {
                setReminders((current) => current.map((r) => (r.id === data.reminder.id ? data.reminder : r)));
              }
              triggerDueAlert(data);
            }
          } catch (err) {
            console.error("[Reminders WS Message Error]", err);
          }
        };

        ws.onclose = () => {
          clearInterval(pingInterval);
          if (!isDisposed) reconnectTimeout = setTimeout(connectWs, 3000);
        };

        ws.onerror = () => {
          if (ws) ws.close();
        };
      } catch (err) {
        if (!isDisposed) reconnectTimeout = setTimeout(connectWs, 3000);
      }
    }

    connectWs();

    return () => {
      isDisposed = true;
      clearInterval(pingInterval);
      clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, [patient?.id, language]);

  useEffect(() => () => {
    if (recordingTimeoutRef.current) window.clearTimeout(recordingTimeoutRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (audioPlaybackRef.current) {
      audioPlaybackRef.current.pause();
      audioPlaybackRef.current = null;
    }
  }, []);

  async function refreshConversations() {
    const result = await apiRequest("/chat/conversations");
    setConversations(result.conversations || []);
  }

  async function createConversation(activate = true) {
    const result = await apiRequest("/chat/conversations", {
      method: "POST",
      body: JSON.stringify({ title: ui.newChat }),
    });
    const conversation = result.conversation;
    setConversations((current) => [conversation, ...current.filter((item) => item.id !== conversation.id)]);
    if (activate) {
      setActiveTab("chat");
      setLoadingMessages(false);
      setMessages([]);
      setActiveConversationId(conversation.id);
      setDraft("");
    }
    return conversation.id;
  }

  function sortConversationList(items) {
    return [...items].sort((a, b) =>
      Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) ||
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")) ||
      Number(b.id) - Number(a.id)
    );
  }

  async function renameConversation(conversation) {
    setOpenConversationMenuId(null);
    const nextTitle = window.prompt(ui.renameChatPrompt || "Rename conversation:", conversation.title || ui.newChat);
    if (nextTitle == null) return;
    const title = nextTitle.trim();
    if (!title) {
      setChatError(ui.renameChatPrompt || "Conversation title cannot be empty.");
      return;
    }
    try {
      setChatError("");
      const result = await apiRequest(`/chat/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      setConversations((current) => sortConversationList(current.map((item) =>
        item.id === conversation.id ? { ...item, ...result.conversation } : item
      )));
      setStatusNotice(`${ui.renameChat}: ${title}`);
    } catch (error) {
      setChatError(error.message || "Could not rename this conversation.");
    }
  }

  async function toggleConversationPin(conversation) {
    setOpenConversationMenuId(null);
    try {
      setChatError("");
      const isPinned = !conversation.isPinned;
      const result = await apiRequest(`/chat/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPinned }),
      });
      setConversations((current) => sortConversationList(current.map((item) =>
        item.id === conversation.id ? { ...item, ...result.conversation } : item
      )));
      setStatusNotice(isPinned ? `${ui.pinChat}: ${conversation.title}` : `${ui.unpinChat}: ${conversation.title}`);
    } catch (error) {
      setChatError(error.message || "Could not update the pinned conversation.");
    }
  }
async function removeConversation(conversation) {
  setOpenConversationMenuId(null);

  const confirmed = window.confirm(
    `${ui.deleteChatConfirm || "Delete this conversation and its messages?"}\n\n${
      conversation.title || ui.newChat
    }`
  );

  if (!confirmed) return;

  try {
    setChatError("");
    setStatusNotice("");

    // Delete conversation from backend
    await apiRequest(`/chat/conversations/${conversation.id}`, {
      method: "DELETE",
    });

    // Remove it immediately from the sidebar
    const remaining = sortConversationList(
      conversations.filter((item) => item.id !== conversation.id)
    );

    setConversations(remaining);

    // If the deleted conversation was currently open
    if (conversation.id === activeConversationId) {
      setMessages([]);
      setActiveAttachments([]);

      if (remaining.length > 0) {
        setActiveTab("chat");
        setLoadingMessages(true);
        setActiveConversationId(remaining[0].id);
      } else {
        setActiveConversationId(null);
        setLoadingMessages(false);
        setActiveTab("chat");
      }
    }

    // Do NOT show "Delete: Medicine timetable"
    setStatusNotice("");
  } catch (error) {
    setChatError(
      error.message || "Could not delete this conversation."
    );
  }
}
  async function handleNewChat() {
    setChatError("");
    setStatusNotice("");
    try {
      await createConversation(true);
      setActiveAttachments([]);
      composerRef.current?.focus();
    } catch (error) {
      setChatError(error.message || ui.createError);
    }
  }

  async function sendMessage(rawContent = draft, options = {}) {
    const content = String(rawContent || "").trim();
    if (!content || sending) return;

    setSending(true);
    setChatError("");
    setStatusNotice("");

    // A quick action can explicitly target the conversation from which its
    // document IDs were collected. Ordinary messages use the active chat.
    let conversationId = options.conversationId ?? activeConversationId;
    const wasNewConversation = conversationId == null;

    try {
      if (conversationId == null) {
        conversationId = await createConversation(false);
      }

      // Never send optimistic/local upload IDs to the API.
      const requestAttachmentIds = Array.isArray(options.attachmentIds)
         ? [
         ...new Set(
         options.attachmentIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ]
  : activeAttachments
      .map((item) => Number(item.id))
      .filter((id) => Number.isInteger(id) && id > 0);


      const requestBody = {
        content,
        displayContent: options.displayContent || content,
        language,
        attachmentIds: requestAttachmentIds,
        quickAction: options.quickAction || null,
      };

      // Development verification: inspect the exact IDs sent in the request.
      if (import.meta.env.DEV) {
        console.debug("[Healthcare Chat] POST reply", {
          conversationId,
          quickAction: requestBody.quickAction,
          attachmentIds: requestBody.attachmentIds,
        });
      }

      const result = await apiRequest(`/chat/conversations/${conversationId}/reply`, {
        method: "POST",
        body: JSON.stringify(requestBody),
      });

      setActiveConversationId(conversationId);
      setMessages((current) => wasNewConversation
        ? (result.messages || [])
        : [...current, ...(result.messages || [])]);
      setDraft("");
      setActiveAttachments([]);
      await refreshConversations();

      // Refresh document-to-conversation links written by the backend.
      try {
        const documentResult = await apiRequest("/documents");
        setDocuments(documentResult.documents || []);
      } catch {
        // A successful chat reply should not fail because history refresh failed.
      }

      if (activeTab !== "chat") setActiveTab("chat");
    } catch (error) {
      setChatError(error.message || ui.saveError);
    } finally {
      setSending(false);
    }
  }

  function buildQuickActionPrompt(action, hasDocumentContext = false) {
    const languageName = ({ en: "English", hi: "Hindi", od: "Odia", te: "Telugu" })[language] || "English";
    const target = hasDocumentContext
      ? "PRIMARY SOURCE: the attached document(s) in this request. Inspect their extracted text and any attached images. Do not summarize or repeat a previous refusal instead of processing the document. Treat this as an explicit document operation even if the patient's earlier question was unrelated."
      : "Use the most recent substantive assistant answer and the relevant earlier conversation as context. If the request needs a prescription and none is present, ask the patient to attach one.";
    const instructions = {
      simple: `Perform the Explain simply action in ${languageName}. ${target} Explain the relevant source in plain language with short paragraphs and clearly highlighted key points. Preserve warnings and uncertainty.`,
      translate: language === "en"
        ? `Perform the Translate action. Translate the attached medical document/prescription faithfully into Hindi (हिंदी) with clear explanation, preserving medicine names, numbers, units, and dosage instructions accurately. ${target}`
        : `Perform the Translate action into ${languageName}. ${target} Translate the relevant source faithfully. Preserve medicine names, numbers, units, dosage instructions, dates, and warnings; do not add facts.`,
      timetable: `Perform the Medicine timetable action in ${languageName}. ${target} Extract a medicine timetable only when a prescription or explicit medication instructions are present. Use a properly formatted Markdown table with columns Medicine, Dose, Frequency, Timing, and Duration. Copy only details explicitly supported by the source; for missing details write “Not specified”. If the attached document is not a prescription or contains no medicine instructions, clearly say that no prescription instructions were found and ask the patient to upload a clear prescription. Do not respond with a generic out-of-scope refusal and do not invent any dose or schedule.`,
      precautions: `Perform the Precautions action in ${languageName}. ${target} List only relevant precautions, warnings, and items that the patient should confirm with a qualified clinician. Do not invent prescription facts or give a definitive diagnosis.`,
      summarize: `Perform the Summarize action in ${languageName}. ${target} Summarize the attached document(s) first, not the last assistant answer, when document context is available. Give 4–6 concise bullet points, preserve important dates, findings, instructions, and warnings, and mention when information is unclear. If no document is available, summarize the most recent substantive assistant answer instead`,
    };
    return instructions[action];
  }

  function handleQuickAction(action) {
    const labels = {
      simple: ui.explainSimply,
      translate: ui.translate,
      timetable: ui.timetable,
      precautions: ui.precautions,
      summarize: ui.summarize,
    };

    // Normalize both API naming styles. Some responses expose conversationId,
    // while others expose conversation_id.
    const getConversationId = (item) => item?.conversationId ?? item?.conversation_id ?? null;
    const isPersistedDocument = (item) => {
      const id = Number(item?.id);
      return Number.isInteger(id) && id > 0 && !item?.localUpload;
    };

    const currentConversationId = activeConversationId;
    const validActiveAttachments = activeAttachments.filter(isPersistedDocument);
    const activeIds = new Set(validActiveAttachments.map((item) => String(item.id)));

    const linkedDocuments = currentConversationId == null
      ? []
      : documents.filter((item) =>
          String(getConversationId(item)) === String(currentConversationId)
          && isPersistedDocument(item)
        );

    // Prioritize explicitly attached files, then add documents linked to this
    // conversation. Deduplicate and cap to the backend's five-file limit.
    const targetDocuments = [
      ...validActiveAttachments,
      ...linkedDocuments.filter((item) => !activeIds.has(String(item.id))),
    ].slice(0, 5);

    const attachmentIds = [...new Set(
      targetDocuments
        .map((item) => Number(item.id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )];

    if (import.meta.env.DEV) {
      console.debug("[Healthcare Chat] Quick action selected", {
        action,
        conversationId: currentConversationId,
        attachmentIds,
        documentCount: targetDocuments.length,
      });
    }

    sendMessage(buildQuickActionPrompt(action, attachmentIds.length > 0), {
      conversationId: currentConversationId,
      displayContent: labels[action] || action,
      attachmentIds,
      quickAction: action,
    });
  }
  async function uploadFiles(fileList, attachToChat) {
    const files = Array.from(fileList || []);
    if (!files.length || uploading) return;
    const uploadBatchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticItems = attachToChat ? files.map((file, index) => ({
      id: `local-upload-${uploadBatchId}-${index}`,
      originalName: file.name,
      extension: file.name.includes(".") ? `.${file.name.split(".").pop().toLowerCase()}` : "",
      sizeBytes: file.size,
      processingStatus: "processing",
      localUpload: true,
    })) : [];
    const optimisticIds = new Set(optimisticItems.map((item) => item.id));
    if (optimisticItems.length) setLocalUploadItems((current) => [...current, ...optimisticItems]);
    setUploading(true);
    setChatError("");
    setStatusNotice("");
    try {
      let conversationId = attachToChat ? activeConversationId : null;
      if (attachToChat && conversationId == null) {
        conversationId = await createConversation(true);
      }
      const uploadedDocuments = [];
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        form.append("language", language);
        if (conversationId != null) form.append("conversation_id", String(conversationId));
        const result = await apiRequest("/documents", { method: "POST", body: form });
        uploadedDocuments.push(result.document);
        // Keep the compact processing label visible until this upload batch finishes.
      }
      setDocuments((current) => {
        const ids = new Set(uploadedDocuments.map((item) => String(item.id)));
        return [...uploadedDocuments, ...current.filter((item) => !ids.has(String(item.id)))];
      });
      if (attachToChat) {
        setActiveAttachments((current) => {
          const ids = new Set(current.map((item) => String(item.id)));
          return [...current, ...uploadedDocuments.filter((item) => !ids.has(String(item.id)))].slice(0, 5);
        });
        setActiveTab("chat");
        // Chat uploads show their status next to the attachment in the composer.
      } else {
        setStatusNotice(`${uploadedDocuments.length} ${ui.uploadedToDocuments}`);
      }
    } catch (error) {
      setChatError(error.message || ui.uploadError);
    } finally {
      setLocalUploadItems((current) => current.filter((item) => !optimisticIds.has(item.id)));
      setUploading(false);
      if (chatFileInputRef.current) chatFileInputRef.current.value = "";
      if (docsFileInputRef.current) docsFileInputRef.current.value = "";
    }
  }

  async function viewDocumentDetails(document) {
    setDocumentDetails(document);
    setLoadingDocumentDetails(true);
    setChatError("");
    try {
      const result = await apiRequest(`/documents/${document.id}`);
      setDocumentDetails(result.document);
    } catch (error) {
      setChatError(error.message || workspaceCopy.en.loadError);
    } finally {
      setLoadingDocumentDetails(false);
    }
  }

  async function askAboutDocument(document) {
    if (["pending", "processing"].includes(document.processingStatus)) {
      setStatusNotice(ui.processingWait);
      return;
    }
    if (document.processingStatus === "failed" && !IMAGE_EXTENSIONS_FOR_UI.has(document.extension) && !document.hasExtractedText) {
      setChatError(document.processingError || ui.noExtractedText);
      return;
    }

    setChatError("");
    setStatusNotice("");
    setDocumentDetails(null);

    try {
      // Documents uploaded in a chat carry that chat's conversationId. Open that
      // exact conversation instead of leaving the currently selected (latest) chat active.
      let targetConversationId = document.conversationId ?? null;
      if (targetConversationId != null) {
        let linkedConversation = conversations.find(
          (item) => String(item.id) === String(targetConversationId),
        );

        // Refresh history if the document points to a conversation not in local state.
        if (!linkedConversation) {
          const result = await apiRequest("/chat/conversations");
          const latestConversations = result.conversations || [];
          setConversations(latestConversations);
          linkedConversation = latestConversations.find(
            (item) => String(item.id) === String(targetConversationId),
          );
        }

        // If the original chat exists, select it so its messages load from the API.
        if (linkedConversation) {
          targetConversationId = linkedConversation.id;
          if (String(activeConversationId) !== String(targetConversationId)) {
            setMessages([]);
            setLoadingMessages(true);
            setActiveConversationId(targetConversationId);
          }
        } else {
          // A stale/missing conversation link is handled like an unlinked document.
          targetConversationId = null;
        }
      }

      if (targetConversationId == null) {
        // A document uploaded from My Documents may not belong to any chat yet.
        // Give it its own new conversation rather than attaching it to the latest chat.
        await createConversation(true);
      } else {
        setActiveTab("chat");
      }

      // Replace old attachments so documents from the previously active chat cannot leak in.
      setActiveAttachments([document]);
      setDraft(language === "hi"
        ? "कृपया इस दस्तावेज़ का सारांश दें और इसके मुख्य बिंदु समझाएँ।"
        : language === "od"
          ? "ଦୟାକରି ଏହି ଡକ୍ୟୁମେଣ୍ଟର ସାରାଂଶ ଦେଇ ମୁଖ୍ୟ ବିଷୟଗୁଡ଼ିକୁ ବୁଝାନ୍ତୁ।"
          : "Please summarize this document and explain its key points.");
      window.setTimeout(() => composerRef.current?.focus(), 0);
    } catch (error) {
      setChatError(error.message || "Could not open the conversation linked to this document.");
    }
  }

  async function downloadDocument(document) {
    try {
      const response = await fetch(`${API}/documents/${document.id}/download`, { credentials: "include" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || "Could not download this document.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = window.document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = document.originalName || "document";
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setChatError(error.message || workspaceCopy.en.loadError);
    }
  }


  async function removeDocument(document) {
    if (!window.confirm(`${ui.delete} “${document.originalName}”?`)) return;
    try {
      await apiRequest(`/documents/${document.id}`, { method: "DELETE" });
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      setActiveAttachments((current) => current.filter((item) => item.id !== document.id));
    } catch (error) {
      setChatError(error.message || workspaceCopy.en.loadError);
    }
  }

  function stopVoiceRecording() {
    if (recordingTimeoutRef.current) window.clearTimeout(recordingTimeoutRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function toggleVoiceRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setChatError(ui.micUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recorderChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : undefined;
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data?.size) recorderChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        setVoiceRecording(false);
        if (recordingTimeoutRef.current) window.clearTimeout(recordingTimeoutRef.current);
        const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) return;
        setTranscribing(true);
        setChatError("");
        try {
          const form = new FormData();
          const extension = (recorder.mimeType || "").includes("ogg") ? "ogg" : "webm";
          form.append("audio", blob, `voice-input.${extension}`);
          form.append("language", language);
          const result = await apiRequest("/speech/transcribe", { method: "POST", body: form });
          setDraft((current) => `${current}${current.trim() ? " " : ""}${result.transcript}`);
          setStatusNotice(ui.voiceTranscribed);
          composerRef.current?.focus();
        } catch (error) {
          setChatError(error.message || ui.voiceError);
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      setVoiceRecording(true);
      setStatusNotice(ui.recording);
      recordingTimeoutRef.current = window.setTimeout(() => {
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      }, 25000);
    } catch (error) {
      setChatError(error.name === "NotAllowedError" ? ui.micPermission : (error.message || ui.voiceError));
    }
  }

  function stopSpeaking() {
    playbackRequestRef.current += 1;
    if (audioPlaybackRef.current) {
      audioPlaybackRef.current.pause();
      try { audioPlaybackRef.current.currentTime = 0; } catch { /* Ignore an unloaded audio stream. */ }
      audioPlaybackRef.current = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
  }

  async function speakMessage(content, messageId) {
    const plainText = String(content || "").trim();
    if (!plainText) return;
    stopSpeaking();
    const requestId = playbackRequestRef.current;
    setSpeakingMessageId(messageId);
    const finishPlayback = () => {
      if (playbackRequestRef.current === requestId) setSpeakingMessageId(null);
    };

    // Prefer Sarvam TTS for short replies; use browser speech if Sarvam is unavailable.
    if (plainText.length <= 1200) {
      try {
        const result = await apiRequest("/speech/synthesize", {
          method: "POST",
          body: JSON.stringify({ text: plainText, language }),
        });
        if (requestId !== playbackRequestRef.current) return;
        if (result.audioBase64) {
          const audio = new Audio(`data:${result.mimeType || "audio/wav"};base64,${result.audioBase64}`);
          audioPlaybackRef.current = audio;
          audio.addEventListener("ended", finishPlayback, { once: true });
          audio.addEventListener("error", finishPlayback, { once: true });
          await audio.play();
          return;
        }
      } catch {
        if (requestId !== playbackRequestRef.current) return;
        // Continue with browser speech if Sarvam is unavailable or the answer is too long.
      }
    }
    if (requestId !== playbackRequestRef.current) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setSpeakingMessageId(null);
      setChatError("Text-to-speech is not supported by this browser.");
      return;
    }
    const utterance = new window.SpeechSynthesisUtterance(plainText);
    utterance.lang = getLanguageLocale(language);
    utterance.onend = finishPlayback;
    utterance.onerror = finishPlayback;
    window.speechSynthesis.speak(utterance);
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopiedMessageId(message.id);
      window.setTimeout(() => setCopiedMessageId(null), 1600);
    } catch {
      setChatError("Clipboard access was blocked by the browser.");
    }
  }

  async function getReminderAuthTicket() {
    const response = await fetch(`${API}/reminders/auth-ticket`, {
      method: "POST",
      credentials: "include",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ticket) {
      throw new Error(data.message || data.error || "Unable to authorize reminders.");
    }
    return data.ticket;
  }

  async function reminderApiRequest(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const ticket = await getReminderAuthTicket();
    headers.Authorization = `Bearer ${ticket}`;
    const response = await fetch(`${REMINDERS_API}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || data.error || `Reminder request failed (${response.status})`);
    }
    return data;
  }

  async function loadReminders() {
    try {
      setLoadingReminders(true);
      const result = await reminderApiRequest("");
      setReminders(result.reminders || []);
    } catch (error) {
      console.warn("Could not load reminders:", error.message);
    } finally {
      setLoadingReminders(false);
    }
  }

  function requestNotificationPermission() {
    if (typeof window !== "undefined" && "Notification" in window) {
      Notification.requestPermission().then((perm) => {
        setNotificationPermission(perm);
        if (perm === "granted") {
          new Notification("Medication Reminders", {
            body: "Browser notifications are now enabled! You will be notified when reminders are due.",
            icon: "/favicon.svg",
          });
        }
      });
    }
  }

  function sendTestNotification() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const timeStr = `${hours}:${minutes}`;
    const firstActive = reminders.find((r) => isReminderEnabled(r) && !r.completed);
    const title = firstActive?.title || "pan 40";
    const meta = firstActive ? parseReminderNotes(firstActive.notes) : null;
    const dosage = meta?.dosage || meta?.userNotes || "1 tablet • Before meals";

    playReminderChime();
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(`TIME TO TAKE YOUR MEDICINE · ${formatReminderTime(timeStr, language)}`, {
          body: `${title} — ${dosage}`,
          icon: "/favicon.svg",
        });
      } catch (err) {
        console.warn("Notification error:", err);
      }
    }
    setDuePopup({
      reminder: firstActive || { id: 9999, title },
      id: firstActive?.id || 9999,
      title,
      dosage,
      time: timeStr,
      date: reminderLocalDate(),
    });
  }

  async function saveReminder(event) {
    event.preventDefault();
    const title = reminderDraft.title.trim();
    const startDate = reminderDraft.startDate || reminderLocalDate();
    const times = [...new Set((reminderDraft.times || []).filter(Boolean))].sort();
    if (!title || !startDate || !times.length) return;
    if (reminderDraft.repeatMode === "specific" && !(reminderDraft.specificDays || []).length) {
      setChatError(reminderText.chooseAtLeastOneDay || "Choose at least one day for this reminder.");
      return;
    }
    if (reminderDraft.endDate && reminderDraft.endDate < startDate) {
      setChatError(reminderText.endBeforeStart || "The end date must be on or after the start date.");
      return;
    }
    setSavingReminder(true);
    setChatError("");

    const payload = {
      title,
      category: reminderDraft.category || "medicine",
      repeatMode: reminderDraft.repeatMode || "once",
      specificDays: reminderDraft.repeatMode === "specific" ? reminderDraft.specificDays || [] : [],
      times,
      startDate,
      endDate: reminderDraft.endDate || "",
      dosage: String(reminderDraft.dosage || reminderDraft.notes || "").trim(),
      userNotes: String(reminderDraft.notes || "").trim(),
    };

    try {
      if (editingReminderId) {
        await reminderApiRequest(`/${editingReminderId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await reminderApiRequest("", { method: "POST", body: JSON.stringify(payload) });
      }
      setReminderDraft(createReminderDraft());
      setSelectedPrescriptionMedicine("");
      setEditingReminderId(null);
      setReminderModalOpen(false);
      setReminderDayOffset(0);
      await loadReminders();
      setStatusNotice(ui.reminderSaved || "Reminder saved successfully.");
    } catch (error) {
      setChatError(error.message || "Could not save reminder.");
    } finally {
      setSavingReminder(false);
    }
  }

  function openEditReminder(reminder) {
    const metadata = parseReminderNotes(reminder.notes);
    const dueDate = String(reminder.dueAt || "").slice(0, 10);
    setEditingReminderId(reminder.id);
    setSelectedPrescriptionMedicine("__custom__");
    setReminderDraft({
      title: reminder.title || "",
      category: metadata.category || "medicine",
      repeatMode: metadata.repeatMode || "once",
      specificDays: Array.isArray(metadata.specificDays) ? metadata.specificDays : [],
      times: reminderTimes(reminder).length ? reminderTimes(reminder) : [String(reminder.dueAt || "").slice(11, 16) || "08:00"],
      startDate: metadata.startDate || dueDate || reminderLocalDate(),
      endDate: metadata.endDate || "",
      dosage: metadata.dosage || "",
      notes: String(metadata.userNotes || "").slice(0, 160),
    });
    setReminderModalOpen(true);
    setChatError("");
    setStatusNotice("");
  }

  async function setReminderEnabled(reminder) {
    try {
      await reminderApiRequest(`/${reminder.id}/toggle`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !isReminderEnabled(reminder) }),
      });
      await loadReminders();
    } catch (error) {
      setChatError(error.message || "Could not change reminder status.");
    }
  }

  function updateReminderTime(index, value) {
    setReminderDraft((current) => ({
      ...current,
      times: current.times.map((time, timeIndex) => timeIndex === index ? value : time),
    }));
  }

  function addReminderTime(value) {
    setReminderDraft((current) => {
      const currentTimes = current.times || [];
      if (!value) return current;
      const filledTimes = currentTimes.filter(Boolean);
      if (filledTimes.includes(value)) return current;
      return { ...current, times: [...filledTimes, value] };
    });
  }

  function toggleReminderDay(day) {
    setReminderDraft((current) => ({
      ...current,
      specificDays: current.specificDays.includes(day)
        ? current.specificDays.filter((value) => value !== day)
        : [...current.specificDays, day],
    }));
  }

  async function takeReminder(reminder, scheduledDate, scheduledTime) {
    try {
      await reminderApiRequest(`/${reminder.id}/take`, {
        method: "POST",
        body: JSON.stringify({ date: scheduledDate, time: scheduledTime }),
      });
      await loadReminders();
    } catch (error) {
      setChatError(error.message || "Could not mark reminder as taken.");
    }
  }

  async function skipReminder(reminder, scheduledDate, scheduledTime) {
    try {
      await reminderApiRequest(`/${reminder.id}/skip`, {
        method: "POST",
        body: JSON.stringify({ date: scheduledDate, time: scheduledTime }),
      });
      await loadReminders();
    } catch (error) {
      setChatError(error.message || "Could not skip reminder.");
    }
  }

  async function undoReminder(reminder, scheduledDate, scheduledTime) {
    try {
      await reminderApiRequest(`/${reminder.id}/undo`, {
        method: "POST",
        body: JSON.stringify({ date: scheduledDate, time: scheduledTime }),
      });
      await loadReminders();
    } catch (error) {
      setChatError(error.message || "Could not undo reminder.");
    }
  }

  async function snoozeReminder(reminderId, minutes = 10, time = null, date = null) {
    try {
      for (const key of Array.from(notifiedClientCacheRef.current)) {
        if (key.startsWith(`${reminderId}_`)) {
          notifiedClientCacheRef.current.delete(key);
        }
      }
      const data = await reminderApiRequest(`/${reminderId}/snooze`, {
        method: "POST",
        body: JSON.stringify({ minutes, time, date }),
      });
      if (data?.reminder?.id) {
        setReminders((current) => current.map((r) => (r.id === data.reminder.id ? data.reminder : r)));
      }
      await loadReminders();
    } catch (error) {
      setChatError(error.message || "Could not snooze reminder.");
    }
  }

  async function deleteReminder(reminder) {
    try {
      await reminderApiRequest(`/${reminder.id}`, { method: "DELETE" });
      setReminders((current) => current.filter((item) => item.id !== reminder.id));
    } catch (error) {
      setChatError(error.message || "Could not delete reminder.");
    }
  }

  async function loadNearbyEmergencyPlaces(lat, lon) {
    // Keep existing results visible while refreshing, and reuse a short-lived cache
    // when the user checks the same neighbourhood again.
    const cacheKey = `${Number(lat).toFixed(2)}:${Number(lon).toFixed(2)}`;
    const cached = emergencyPlacesCacheRef.current.get(cacheKey);
    const cacheTtlMs = 5 * 60 * 1000;
    if (cached && Date.now() - cached.savedAt < cacheTtlMs) {
      const cachedPlaces = cached.places.map((place) => {
        const distanceKm = emergencyDistanceKm(lat, lon, place.lat, place.lon);
        return { ...place, distanceKm, distanceLabel: emergencyDistanceLabel(distanceKm) };
      }).sort((a, b) => a.distanceKm - b.distanceKm);
      setEmergencyPlaces(cachedPlaces);
      setEmergencyPlacesError(cachedPlaces.length ? "" : emergencyUi.noResults);
      setEmergencyPlacesLoading(false);
      return;
    }

    setEmergencyPlacesLoading(true);
    setEmergencyPlacesError("");

    try {
      // Use the local Flask proxy instead of calling public Overpass mirrors from the browser.
      // This avoids browser-side rate limits/CORS/provider failures while preserving the
      // existing 5 km search, caching, sorting, and individual Leaflet markers.
      // The backend now has multiple OSM providers plus a Nominatim fallback.
      // If a provider is briefly busy, give the backend one quick retry before
      // showing an error to the patient.
      let payload;
      try {
        payload = await apiRequest(
          `/emergency/places?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
        );
      } catch (firstError) {
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        payload = await apiRequest(
          `/emergency/places?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
        );
      }
      const seen = new Set();
      const places = (payload.elements || []).map((element) => {
        const tags = element.tags || {};
        const latValue = element.lat ?? element.center?.lat;
        const lonValue = element.lon ?? element.center?.lon;
        if (latValue == null || lonValue == null) return null;
        const category = emergencyPlaceCategory(tags);
        const name = tags.name || tags["name:en"] || tags["name:local"] || `${emergencyUi[category === "hospital" ? "hospitals" : category === "pharmacy" ? "pharmacies" : "clinics"]} (${emergencyUi.unnamed})`;
        const latNumber = Number(latValue);
        const lonNumber = Number(lonValue);
        // OSM can describe the same facility as both a node and a building; deduplicate by name and location.
        const key = `${String(name).trim().toLowerCase()}|${latNumber.toFixed(4)}|${lonNumber.toFixed(4)}`;
        if (seen.has(key)) return null;
        seen.add(key);
        const addressParts = [tags["addr:street"], tags["addr:suburb"], tags["addr:city"] || tags["addr:town"] || tags["addr:village"], tags["addr:postcode"]].filter(Boolean);
        const distanceKm = emergencyDistanceKm(lat, lon, latNumber, lonNumber);
        const openingHours = String(tags.opening_hours || "").toLowerCase();
        return {
          id: `${element.type}-${element.id}`,
          name,
          category,
          lat: latNumber,
          lon: lonNumber,
          distanceKm,
          distanceLabel: emergencyDistanceLabel(distanceKm),
          address: addressParts.join(", ") || tags["addr:full"] || emergencyUi.addressMissing,
          phone: tags["contact:phone"] || tags.phone || "",
          isEmergency: tags.emergency === "yes" || openingHours.includes("24/7"),
          openingHours: tags.opening_hours || "",
          emergency: tags.emergency === "yes",
        };
      }).filter(Boolean).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 80);

      emergencyPlacesCacheRef.current.set(cacheKey, { savedAt: Date.now(), places });
      // Keep the cache bounded to avoid retaining a long session's searches indefinitely.
      if (emergencyPlacesCacheRef.current.size > 12) {
        const oldestKey = emergencyPlacesCacheRef.current.keys().next().value;
        emergencyPlacesCacheRef.current.delete(oldestKey);
      }
      setEmergencyPlaces(places);
      if (places.length === 0) setEmergencyPlacesError(emergencyUi.noResults);
    } catch (error) {
      console.error("Nearby health facility lookup failed:", error);
      setEmergencyPlacesError(error?.message || emergencyUi.placesFailed);
    } finally {
      setEmergencyPlacesLoading(false);
    }
  }

  async function setEmergencyLocationFromCoordinates(lat, lon, fallbackLabel) {
    setEmergencyLocation({ lat, lon, label: fallbackLabel });
    setEmergencyLocationStatus("ready");
    setEmergencyPlacesError("");
    loadNearbyEmergencyPlaces(lat, lon);
    try {
      const reverseUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14`;
      const response = await fetch(reverseUrl, { headers: { Accept: "application/json", "Accept-Language": language } });
      if (!response.ok) return;
      const result = await response.json();
      const address = result.address || {};
      const label = address.suburb || address.neighbourhood || address.town || address.city || address.village || address.county || result.name || fallbackLabel;
      setEmergencyLocation((current) => current && current.lat === lat && current.lon === lon ? { ...current, label } : current);
    } catch {
      // The coordinates and facility search remain useful if reverse geocoding is unavailable.
    }
  }

  function locateEmergencyUser() {
    setEmergencyGuidanceNotice("");
    setEmergencyPlacesError("");
    if (!navigator.geolocation) {
      setEmergencyLocationStatus("error");
      setEmergencyPlacesError(emergencyUi.locationUnavailable);
      return;
    }
    setEmergencyLocationStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (position) => setEmergencyLocationFromCoordinates(position.coords.latitude, position.coords.longitude, emergencyUi.readyLocation),
      (error) => {
        setEmergencyLocationStatus("error");
        setEmergencyPlacesError(error.code === error.PERMISSION_DENIED ? emergencyUi.locationDenied : emergencyUi.locationUnavailable);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  async function searchEmergencyPlace(event) {
    event?.preventDefault?.();
    const queryText = emergencySearch.trim();
    if (!queryText) {
      locateEmergencyUser();
      return;
    }
    setEmergencyLocationStatus("locating");
    setEmergencyPlacesError("");
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(queryText)}`;
      const response = await fetch(url, { headers: { Accept: "application/json", "Accept-Language": language } });
      if (!response.ok) throw new Error("Place lookup failed.");
      const results = await response.json();
      if (!results.length) throw new Error("No place match.");
      const match = results[0];
      const lat = Number(match.lat);
      const lon = Number(match.lon);
      setEmergencyLocation({ lat, lon, label: match.name || match.display_name?.split(",")[0] || queryText });
      setEmergencyLocationStatus("ready");
      await loadNearbyEmergencyPlaces(lat, lon);
    } catch {
      setEmergencyLocationStatus("error");
      setEmergencyPlacesError(emergencyUi.searchFailed);
    }
  }

  function stopEmergencySpeech() {
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    setEmergencySpeaking(false);
  }

  function speakFirstAidGuide() {
    if (typeof window === "undefined" || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setEmergencyGuidanceNotice(emergencyUi.listenUnavailable);
      return;
    }
    window.speechSynthesis.cancel();
    const speechText = [activeFirstAidGuide.title, activeFirstAidGuide.severity, activeFirstAidGuide.when, ...activeFirstAidGuide.steps.map((step, index) => `${index + 1}. ${step}`), emergencyUi.doNot, ...activeFirstAidGuide.dont].join(". ");
    const utterance = new window.SpeechSynthesisUtterance(speechText);
    utterance.lang = getLanguageLocale(language);
    utterance.onend = () => setEmergencySpeaking(false);
    utterance.onerror = () => setEmergencySpeaking(false);
    window.speechSynthesis.speak(utterance);
    setEmergencySpeaking(true);
    setEmergencyGuidanceNotice("");
  }

  function explainFirstAidInChat() {
    stopEmergencySpeech();
    const languageName = language === "hi" ? "Hindi" : language === "od" ? "Odia" : language === "te" ? "Telugu" : "English";
    setDraft(`Explain the first-aid steps for ${activeFirstAidGuide.title} in ${languageName}, using simple language. Include when to call emergency services and what not to do.`);
    setActiveTab("chat");
    setEmergencyGuidanceNotice("");
  }

  const filteredConversations = sortConversationList(conversations).filter((conversation) =>
    String(conversation.title || ui.newChat).toLowerCase().includes(search.trim().toLowerCase())
  );
  const greeting = language === "hi"
    ? `नमस्ते, ${patient.firstName}!`
    : language === "od"
      ? `ନମସ୍କାର, ${patient.firstName}!`
      : language === "te"
        ? `నమస్కారం, ${patient.firstName}!`
        : `Hello, ${patient.firstName}!`;
  const tabItems = [
    { id: "chat", label: ui.chat, icon: "▤" },
    { id: "documents", label: ui.documents, icon: "▧" },
    { id: "reminders", label: ui.reminders, icon: "◷" },
    { id: "emergency", label: ui.emergency, icon: "✚" },
    { id: "profile", label: ui.profile, icon: "♙" },
  ];
  const reminderText = reminderUiCopy[language] || reminderUiCopy.en;
  const emergencyUi = emergencyPageCopy[language] || emergencyPageCopy.en;
  const firstAidLanguageGuides = firstAidGuides[language] || firstAidGuides.en;
  const activeFirstAidGuide = firstAidLanguageGuides[selectedFirstAid] || firstAidGuides.en[selectedFirstAid];
  const filteredEmergencyPlaces = emergencyPlaces.filter((place) => {
    if (emergencyFilter === "all") return true;
    if (emergencyFilter === "emergency") return place.isEmergency;
    return place.category === emergencyFilter;
  });
  const emergencyGoogleMapsUrl = emergencyLocation
    ? `https://www.google.com/maps/search/hospitals+clinics+pharmacies/@${emergencyLocation.lat},${emergencyLocation.lon},14z`
    : "";

  const openReminderForPlace = useCallback((place) => {
    if (!place) return;
    const isPharmacy = place.category === "pharmacy";
    const category = isPharmacy ? "medicine" : "appointment";
    const title = isPharmacy ? `Pharmacy visit: ${place.name}` : `Appointment: ${place.name}`;
    const notes = [place.address, place.phone ? `Tel: ${place.phone}` : ""].filter(Boolean).join(" · ");
    setEditingReminderId(null);
    setReminderDraft({
      ...createReminderDraft(),
      category,
      title: title.slice(0, 150),
      notes: notes.slice(0, 160),
    });
    setSelectedPrescriptionMedicine("");
    setActiveTab("reminders");
    setReminderModalOpen(true);
    setChatError("");
    setStatusNotice("");
  }, []);

  useEffect(() => {
    if (activeTab !== "emergency" || !emergencyLocation || !emergencyMapElementRef.current) return undefined;

    const map = L.map(emergencyMapElementRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      preferCanvas: true,
    }).setView([emergencyLocation.lat, emergencyLocation.lon], 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map);

    const markerLayer = L.layerGroup().addTo(map);
    emergencyLeafletMapRef.current = map;
    emergencyLeafletMarkersRef.current = markerLayer;
    const resizeId = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(resizeId);
      map.remove();
      if (emergencyLeafletMapRef.current === map) emergencyLeafletMapRef.current = null;
      emergencyLeafletMarkersRef.current = null;
    };
  }, [activeTab, emergencyLocation?.lat, emergencyLocation?.lon]);

  useEffect(() => {
    const map = emergencyLeafletMapRef.current;
    const markerLayer = emergencyLeafletMarkersRef.current;
    if (activeTab !== "emergency" || !map || !markerLayer || !emergencyLocation) return;

    markerLayer.clearLayers();
    const popupBody = (titleText, lines, actions = []) => {
      const root = document.createElement("div");
      root.className = "emergency-map-popup";
      const title = document.createElement("strong");
      title.textContent = titleText;
      root.appendChild(title);
      lines.filter(Boolean).forEach((line) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        root.appendChild(paragraph);
      });
      if (actions.length) {
        const actionRow = document.createElement("div");
        actionRow.className = "emergency-map-popup-actions";
        actions.forEach((action) => {
          if (action.onClick) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "emergency-map-popup-reminder-btn";
            btn.textContent = action.label;
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              action.onClick();
            });
            actionRow.appendChild(btn);
          } else {
            const link = document.createElement("a");
            link.href = action.href;
            link.textContent = action.label;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            actionRow.appendChild(link);
          }
        });
        root.appendChild(actionRow);
      }
      return root;
    };

    const userMarker = L.divIcon({
      className: "emergency-map-div-icon",
      html: '<span class="emergency-map-pin emergency-map-user-pin"><span>●</span></span>',
      iconSize: [34, 42],
      iconAnchor: [17, 40],
      popupAnchor: [0, -35],
    });
    L.marker([emergencyLocation.lat, emergencyLocation.lon], { icon: userMarker, zIndexOffset: 1000 })
      .bindPopup(popupBody(emergencyUi.readyLocation || "Your location", [emergencyLocation.label || "Current location"]))
      .addTo(markerLayer);

    const mapPlaces = emergencyPlaces.filter((place) => {
      if (emergencyFilter === "all") return true;
      if (emergencyFilter === "emergency") return place.isEmergency;
      return place.category === emergencyFilter;
    });
    const bounds = [[emergencyLocation.lat, emergencyLocation.lon]];

    mapPlaces.forEach((place) => {
      const iconText = place.category === "hospital" ? "✚" : place.category === "pharmacy" ? "＋" : "⚕";
      const markerIcon = L.divIcon({
        className: "emergency-map-div-icon",
        html: `<span class="emergency-map-pin facility-pin-${place.category}"><span>${iconText}</span></span>`,
        iconSize: [34, 42],
        iconAnchor: [17, 40],
        popupAnchor: [0, -35],
      });
      const directionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${emergencyLocation.lat},${emergencyLocation.lon}`)}&destination=${encodeURIComponent(`${place.lat},${place.lon}`)}&travelmode=driving`;
      const placeMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.lat},${place.lon}`)}`;
      const placeType = place.category === "hospital" ? emergencyUi.hospitals : place.category === "pharmacy" ? emergencyUi.pharmacies : emergencyUi.clinics;
      const marker = L.marker([place.lat, place.lon], { icon: markerIcon, title: place.name, riseOnHover: true });
      marker.bindPopup(popupBody(place.name, [
        `${placeType}${place.isEmergency ? ` · ${emergencyUi.emergencyOnly}` : ""} · ${place.distanceLabel}`,
        place.address,
        place.phone ? `☎ ${place.phone}` : "",
      ], [
        { label: emergencyUi.directions, href: directionsUrl },
        { label: emergencyUi.map, href: placeMapUrl },
        { label: `⏰ ${reminderText.setReminder || "Set reminder"}`, onClick: () => openReminderForPlace(place) },
      ]));
      marker.addTo(markerLayer);
      bounds.push([place.lat, place.lon]);
    });

    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds).pad(0.12), { maxZoom: 14, animate: false });
    } else {
      map.setView([emergencyLocation.lat, emergencyLocation.lon], 14, { animate: false });
    }
  }, [activeTab, emergencyLocation?.lat, emergencyLocation?.lon, emergencyLocation?.label, emergencyPlaces, emergencyFilter, emergencyUi, openReminderForPlace, reminderText]);
  const reminderScheduleDate = reminderLocalDate(shiftedReminderDate(new Date(), reminderDayOffset));
  const selectedDateHeading = reminderDayOffset === 0
    ? reminderText.todaySchedule
    : reminderDayOffset === 1
      ? (language === "hi" ? "कल की समय-सारणी" : language === "od" ? "ଆସନ୍ତାକାଲିର ସୂଚୀ" : "Tomorrow's schedule")
      : reminderDayOffset === -1
        ? (language === "hi" ? "बीते कल की समय-सारणी" : language === "od" ? "ଗତକାଲିର ସୂଚୀ" : "Yesterday's schedule")
        : `${formatReminderDate(reminderScheduleDate, language)} ${language === "hi" ? "की समय-सारणी" : language === "od" ? "ର ସୂଚୀ" : "schedule"}`;

  // Build chronological occurrences for the selected date
  const scheduledOccurrences = [];
  for (const reminder of reminders) {
    if (!isReminderEnabled(reminder) || !reminderRunsOnDate(reminder, reminderScheduleDate)) continue;
    const metadata = parseReminderNotes(reminder.notes);
    const times = reminderTimes(reminder);
    for (const time of times) {
      const log = (reminder.logs || []).find(
        (l) => l.scheduledDate === reminderScheduleDate && l.scheduledTime === time
      );
      let status = "upcoming";
      let snoozeUntil = null;
      if (log) {
        status = log.status;
      } else if (metadata.repeatMode === "once" && reminder.completed) {
        status = "taken";
      } else if (
        metadata.snoozeUntil &&
        new Date(metadata.snoozeUntil) > currentTime &&
        (!metadata.snoozedDate || metadata.snoozedDate === reminderScheduleDate) &&
        (!metadata.snoozedTime || metadata.snoozedTime === time)
      ) {
        status = "snoozed";
        snoozeUntil = metadata.snoozeUntil;
      }
      scheduledOccurrences.push({
        reminder,
        time,
        date: reminderScheduleDate,
        status,
        snoozeUntil,
        title: reminder.title,
        category: metadata.category || "medicine",
        dosage: metadata.dosage || metadata.userNotes || "",
        repeatMode: metadata.repeatMode || "once",
      });
    }
  }
  scheduledOccurrences.sort((a, b) => a.time.localeCompare(b.time));
  const remindersTakenForSelectedDate = scheduledOccurrences.filter((item) => item.status === "taken").length;
  const remindersForSelectedDate = scheduledOccurrences;

  let nextReminder = null;
  for (const reminder of reminders) {
    const occ = getReminderNextOccurrence(reminder, currentTime);
    if (occ) {
      const candidateDate = new Date(occ.nextAt);
      if (!nextReminder || candidateDate < nextReminder.candidateDate) {
        nextReminder = {
          reminder,
          candidateDate,
          nextAt: occ.nextAt,
          title: reminder.title,
          time: occ.time,
          date: occ.date,
          snoozed: Boolean(occ.snoozed),
        };
      }
    }
  }
  const medicineSuggestions = collectMedicineSuggestions(documents);
  const quickActions = [
    { id: "simple", label: ui.explainSimply, icon: "✧" },
    { id: "timetable", label: ui.timetable, icon: "◷" },
    { id: "precautions", label: ui.precautions, icon: "♢" },
    { id: "summarize", label: ui.summarize, icon: "☷" },
  ];
  const allowedTypes = ".pdf,.doc,.docx,.txt,.md,.rtf,.csv,.tsv,.json,.xml,.html,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp";

  return (
    <main className={`chat-workspace ${darkMode ? "theme-dark" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="chat-sidebar">
        <a className="chat-brand" href="#chat" aria-label="AI-Health Care Assistant chat home">
          <span className="chat-brand-mark">✚</span>
          <span><strong>AI-Health Care Assistant</strong><small>{ui.chat}</small></span>
        </a>
        <button type="button" className="chat-new-button" onClick={handleNewChat}>
          <span aria-hidden="true">＋</span> {ui.newChat}
        </button>
        <label className="chat-search">
          <span aria-hidden="true">⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={ui.search} aria-label={ui.search} />
        </label>
        <div className="chat-history-label">{ui.history}</div>
        <nav className="chat-history-list" aria-label={ui.history}>
          {loadingHistory ? <p className="chat-sidebar-message">{ui.loading}</p> : null}
          {!loadingHistory && filteredConversations.length === 0 ? <p className="chat-sidebar-message">{ui.empty}</p> : null}
          {filteredConversations.map((conversation) => (
            <div
              key={conversation.id}
              className={`chat-history-item ${conversation.id === activeConversationId ? "active" : ""} ${conversation.isPinned ? "pinned" : ""}`}
            >
              <button
                type="button"
                className="chat-history-open"
                onClick={() => {
                  setOpenConversationMenuId(null);
                  if (conversation.id !== activeConversationId) {
                    setActiveTab("chat");
                    setLoadingMessages(true);
                    setChatError("");
                    setMessages([]);
                    setActiveConversationId(conversation.id);
                    setActiveAttachments([]);
                  }
                }}
                title={conversation.title}
              >
                <span className="chat-history-icon" aria-hidden="true">{conversation.isPinned ? "📌" : "▤"}</span>
                <span className="chat-history-text">
                  <span className="chat-history-title">{conversation.title || ui.newChat}</span>
                  {conversation.updatedAt ? <small className="chat-history-time">{formatHistoryTimestamp(conversation.updatedAt, language)}</small> : null}
                </span>
              </button>
              <div className="chat-history-menu-wrap">
                <button
                  type="button"
                  className="chat-history-menu-button"
                  aria-label={`Options for ${conversation.title || ui.newChat}`}
                  aria-haspopup="menu"
                  aria-expanded={openConversationMenuId === conversation.id}
                  title="Conversation options"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenConversationMenuId((current) => current === conversation.id ? null : conversation.id);
                  }}
                >
                  ⋯
                </button>
                {openConversationMenuId === conversation.id ? (
                  <div className="chat-history-menu" role="menu" onClick={(event) => event.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => renameConversation(conversation)}><span aria-hidden="true">✎</span>{ui.renameChat}</button>
                    <button type="button" role="menuitem" onClick={() => toggleConversationPin(conversation)}><span aria-hidden="true">⌑</span>{conversation.isPinned ? ui.unpinChat : ui.pinChat}</button>
                    <div className="chat-history-menu-divider" />
                    <button type="button" role="menuitem" className="danger" onClick={() => removeConversation(conversation)}><span aria-hidden="true">⌫</span>{ui.deleteChat}</button>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </nav>
        <div className="chat-sidebar-footer">
          <div className="chat-patient-avatar">{String(patient.firstName || "P").charAt(0).toUpperCase()}</div>
          <div className="chat-patient-info"><strong>{patient.firstName} {patient.lastName}</strong><small>{patient.email}</small></div>
          <button type="button" className="chat-logout-icon" onClick={onLogout} aria-label={ui.logout} title={ui.logout}>↪</button>
        </div>
      </aside>

      <section className="chat-main" id="chat">
        <header className="chat-topbar">
          <button
            type="button"
            className="chat-sidebar-toggle"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            title={sidebarCollapsed ? ui.sidebarShow : ui.sidebarHide}
            aria-label={sidebarCollapsed ? ui.sidebarShow : ui.sidebarHide}
            aria-expanded={!sidebarCollapsed}
          >
            <span aria-hidden="true">{sidebarCollapsed ? "☰" : "◧"}</span>
          </button>
          <div className="chat-topbar-title">
            <span className="chat-online-dot" />
            <strong>{ui.chat}</strong>
            <span className="chat-encryption-label">{ui.signedIn}</span>
          </div>
          <nav className="chat-main-nav" aria-label="Main sections">
            {tabItems.map((tab) => (
              <button type="button" key={tab.id} className={`chat-nav-tab ${activeTab === tab.id ? "active" : ""}`} onClick={() => { stopEmergencySpeech(); if (tab.id === "documents" && activeTab !== "documents") setLoadingDocuments(true); if (tab.id === "reminders" && activeTab !== "reminders") setLoadingReminders(true); setActiveTab(tab.id); setChatError(""); setStatusNotice(""); }}>
                <span aria-hidden="true">{tab.icon}</span>{tab.label}
              </button>
            ))}
          </nav>
          <div className="chat-topbar-actions">
            <a className="chat-call108-button" href="tel:108" aria-label={ui.call108} title={ui.call108}>☎ <span>{ui.call108}</span></a>
            <button type="button" className="chat-theme-button" onClick={() => setDarkMode((value) => !value)} title={darkMode ? ui.themeLight : ui.themeDark} aria-label={darkMode ? ui.themeLight : ui.themeDark}>{darkMode ? "☀" : "☾"}</button>
            <label className="chat-language-select">
              <span aria-hidden="true">◎</span>
              <select aria-label={content[language].language} value={language} onChange={(event) => onLanguageChange(event.target.value)}>
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="od">ଓଡ଼ିଆ</option>
              </select>
            </label>
            <button type="button" className="chat-logout-button" onClick={onLogout}>{ui.logout}</button>
          </div>
        </header>

        {chatError ? <div role="alert" className="chat-error-banner global-chat-error">{chatError}</div> : null}
        {statusNotice ? <div role="status" className="chat-status-banner">{statusNotice}</div> : null}

        {activeTab === "chat" ? <>
          <div className="chat-conversation-scroll" ref={chatConversationScrollRef}>
            {loadingMessages ? <div className="chat-loading-state"><span className="loading-spinner" />{ui.loadingMessages}</div> : null}
            {!loadingMessages && messages.length === 0 ? (
              <div className="chat-welcome-state">
                <div className="chat-welcome-icon">✚</div>
                <p className="chat-welcome-eyebrow">AI-Health Care Assistant · Healthcare assistance</p>
                <h1>{greeting}<br /><span>{ui.greeting}</span></h1>
                <p className="chat-welcome-subtitle">{ui.subtitle}</p>
                <div className="chat-prompt-grid">
                  {[ui.prompt1, ui.prompt2, ui.prompt3, ui.prompt4].map((prompt) => (
                    <button key={prompt} type="button" className="chat-prompt-card" onClick={() => { setDraft(prompt); composerRef.current?.focus(); }}>
                      <span>{prompt}</span><span className="chat-prompt-arrow" aria-hidden="true">↗</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {!loadingMessages && messages.length > 0 ? (
              <div className="chat-message-list">
                {messages.map((message) => (
                  <article className={`chat-message ${message.role === "user" ? "user-message" : "assistant-message"}`} key={message.id}>
                    {message.role !== "user" ? <span className="chat-message-avatar">✚</span> : null}
                    <div className="chat-message-body">
                      <div className="chat-message-role">{message.role === "user" ? ui.you : ui.assistant}</div>
                      <div className="chat-message-content">{message.role === "user" ? message.content : <FormattedMessage content={message.content} />}</div>
                      {message.createdAt ? <time className="chat-message-time">{new Date(message.createdAt.replace(" ", "T") + (message.createdAt.endsWith("Z") ? "" : "Z")).toLocaleString(getLanguageLocale(language), { dateStyle: "medium", timeStyle: "short" })}</time> : null}
                      {message.role !== "user" ? <div className="chat-message-actions">
                        <button type="button" className="chat-listen-audio-button" onClick={() => speakMessage(message.content, message.id)} title={ui.listen}>◖)) {ui.listen}</button>
                        <button
                          type="button"
                          className="chat-stop-audio-button"
                          onClick={stopSpeaking}
                          disabled={String(speakingMessageId) !== String(message.id)}
                          title={ui.stopAudio}
                          aria-label={ui.stopAudio}
                        >■ {ui.stopAudio}</button>
                        <button type="button" onClick={() => copyMessage(message)} title={ui.copy}>▢ {copiedMessageId === message.id ? ui.copied : ui.copy}</button>
                      </div> : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
            <div ref={messagesEndRef} />
            {sending ? <div className="chat-ai-thinking" role="status"><span className="loading-spinner" />{ui.generating}</div> : null}
          </div>

          <footer className="chat-composer-region">
            <div className="chat-quick-actions" aria-label="Healthcare actions">
              {quickActions.map((action) => <button key={action.id} type="button" className="chat-quick-action" onClick={() => handleQuickAction(action.id)} disabled={sending || transcribing}>
                <span aria-hidden="true">{action.icon}</span>{action.label}
              </button>)}
            </div>
            {(localUploadItems.length > 0 || activeAttachments.length > 0) ? <div className="chat-active-attachments" aria-live="polite" aria-label={ui.documentProcessingTitle}>
              {localUploadItems.map((item) => <span key={item.id} className="chat-attachment-pill chat-attachment-pending">
                <span className="loading-spinner chat-attachment-spinner" aria-hidden="true" />
                <span className="chat-attachment-name" title={item.originalName}>{item.originalName}</span>
                <small>{ui.uploadInProgress}</small>
              </span>)}
              {activeAttachments.map((item) => {
                const status = item.processingStatus || (item.hasExtractedText ? "completed" : "ready");
                const isPending = status === "processing" || status === "pending";
                const isFailed = status === "failed";
                const statusLabel = isPending ? ui.processingLabel : isFailed ? ui.failedLabel : status === "partial" ? ui.partialLabel : status === "completed" ? ui.completedLabel : ui.readyForQuestion;
                return <span key={item.id} className={`chat-attachment-pill ${isPending ? "chat-attachment-pending" : isFailed ? "chat-attachment-failed" : "chat-attachment-ready"}`}>
                  {isPending ? <span className="loading-spinner chat-attachment-spinner" aria-hidden="true" /> : <span className="chat-attachment-file-icon" aria-hidden="true">{isFailed ? "!" : status === "completed" ? "✓" : "▧"}</span>}
                  <span className="chat-attachment-name" title={item.originalName}>{item.originalName}</span>
                  <small>{statusLabel}</small>
                  <button type="button" onClick={() => setActiveAttachments((current) => current.filter((file) => file.id !== item.id))} aria-label={ui.removeAttachment} title={ui.removeAttachment}>×</button>
                </span>;
              })}
            </div> : null}
            <div className="chat-storage-note"><span aria-hidden="true">ⓘ</span> {ui.storageNotice}</div>
            <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
              <textarea
                ref={composerRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={ui.placeholder}
                aria-label={ui.placeholder}
                rows={2}
                maxLength={50000}
                disabled={sending}
              />
              <div className="chat-composer-toolbar">
                <div className="chat-composer-tools">
                  <input ref={chatFileInputRef} className="visually-hidden-file-input" type="file" accept={allowedTypes} multiple onChange={(event) => uploadFiles(event.target.files, true)} />
                  <button type="button" className="chat-tool-button" title={ui.upload} aria-label={ui.upload} disabled={uploading || sending} onClick={() => chatFileInputRef.current?.click()}>{uploading ? "…" : "↥"}</button>
                  <label className="chat-composer-language-control" title={content[language].language}>
                    <span aria-hidden="true">文</span>
                    <select aria-label={content[language].language} value={language} onChange={(event) => onLanguageChange(event.target.value)} disabled={sending || transcribing}>
                      <option value="en">English</option>
                      <option value="hi">हिन्दी</option>
                      <option value="od">ଓଡ଼ିଆ</option>
                    </select>
                  </label>
                  <button type="button" className={`chat-mic-button ${voiceRecording ? "recording" : ""}`} title={ui.micStart} aria-label={ui.micStart} disabled={sending || transcribing || uploading || voiceRecording} onClick={toggleVoiceRecording}>{transcribing ? <span className="chat-send-spinner" /> : "🎙"}</button>
                  {voiceRecording ? <button type="button" className="chat-recording-stop-button" onClick={stopVoiceRecording} title={ui.micStop}><span aria-hidden="true">■</span><span>{ui.micStop}</span></button> : null}
                  <span className="chat-composer-hint">{voiceRecording ? ui.recording : transcribing ? ui.transcribing : ui.enterHint}</span>
                </div>
                <button type="submit" className="chat-send-button" disabled={!draft.trim() || sending || uploading || transcribing || activeAttachments.some((item) => ["pending", "processing"].includes(item.processingStatus))} aria-label={ui.send} title={ui.send}>
                  {sending ? <span className="chat-send-spinner" /> : <span aria-hidden="true">↑</span>}
                </button>
              </div>
            </form>
            <p className="chat-medical-disclaimer">{ui.disclaimer}</p>
          </footer>
        </> : null}

        {activeTab === "documents" ? <section className="workspace-page-scroll">
          <div className="workspace-page-heading"><div><span className="workspace-eyebrow">AI-HEALTH CARE ASSISTANT</span><h1>{ui.documents}</h1><p>{ui.docsSubtitle}</p></div>
            <label className="workspace-primary-button"><input ref={docsFileInputRef} className="visually-hidden-file-input" type="file" accept={allowedTypes} multiple onChange={(event) => uploadFiles(event.target.files, false)} />{uploading ? ui.uploadInProgress : `＋ ${ui.upload}`}</label>
          </div>
          {loadingDocuments ? <div className="workspace-empty-state"><span className="loading-spinner" />{ui.loading}</div> : null}
          {!loadingDocuments && documents.length === 0 ? <div className="workspace-empty-state"><span className="workspace-empty-icon">▧</span><h2>{ui.noDocuments}</h2><p>{ui.documentsTypesHelp}</p></div> : null}
          {!loadingDocuments && documents.length > 0 ? (
            <div className="workspace-doc-stats-strip">
              <div className="workspace-doc-stat-pill">
                <span className="doc-stat-num">{documents.length}</span>
                <span className="doc-stat-lbl">Stored Documents</span>
              </div>
              <div className="workspace-doc-stat-pill">
                <span className="doc-stat-num">{documents.filter(d => (d.processingStatus || (d.hasExtractedText ? "completed" : "failed")) === "completed").length}</span>
                <span className="doc-stat-lbl">Processed & Ready</span>
              </div>
              <div className="workspace-doc-stat-pill">
                <span className="doc-stat-num">
                  {((documents.reduce((acc, d) => acc + (d.sizeBytes || 0), 0)) / 1024).toFixed(0)} KB
                </span>
                <span className="doc-stat-lbl">Total Storage</span>
              </div>
              <div className="workspace-doc-stat-pill">
                <span className="doc-stat-num">PDF / PNG / JPG / TXT</span>
                <span className="doc-stat-lbl">Supported Types</span>
              </div>
            </div>
          ) : null}
          <div className="workspace-document-grid">
            {documents.map((document) => {
              const status = document.processingStatus || (document.hasExtractedText ? "completed" : "failed");
              const statusLabel = status === "processing" || status === "pending" ? ui.processingLabel
                : status === "completed" ? ui.completedLabel
                  : status === "partial" ? ui.partialLabel : ui.failedLabel;
              const statusTone = status === "completed" ? "ready" : status === "failed" ? "failed" : status === "partial" ? "partial" : "pending";
              return <article className="workspace-document-card" key={document.id}>
                <div className="workspace-document-icon">{document.extension === ".pdf" ? "PDF" : document.extension.replace(".", "").toUpperCase().slice(0, 4) || "FILE"}</div>
                <div className="workspace-document-info">
                  <h3 title={document.originalName}>{document.originalName}</h3>
                  <p>{(document.sizeBytes / 1024).toFixed(0)} KB · {document.createdAt || ""}</p>
                  <span className={`document-status ${statusTone}`}>{statusLabel}</span>
                  {document.summary ? <p className="document-summary-preview">{document.summary.slice(0, 230)}{document.summary.length > 230 ? "…" : ""}</p> : null}
                  {!document.summary && document.processingError ? <p className="document-processing-note">{document.processingError}</p> : null}
                </div>
                <div className="workspace-document-actions">
                  <button type="button" onClick={() => askAboutDocument(document)}>{ui.askAbout}</button>
                  <button type="button" onClick={() => viewDocumentDetails(document)}>{ui.viewDetails}</button>
                  <button type="button" onClick={() => downloadDocument(document)}>{ui.download}</button>
                  <button type="button" className="quiet-danger" onClick={() => removeDocument(document)}>{ui.delete}</button>
                </div>
              </article>;
            })}
            {!loadingDocuments ? (
              <div
                className="workspace-doc-dropzone-card"
                role="button"
                tabIndex={0}
                onClick={() => docsFileInputRef.current?.click()}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); docsFileInputRef.current?.click(); } }}
              >
                <div className="workspace-doc-dropzone-icon">＋</div>
                <h3>Upload Medical Record</h3>
                <p>Add new prescriptions, lab reports or discharge summaries</p>
                <span className="workspace-doc-dropzone-cta">Select files</span>
              </div>
            ) : null}
          </div>
        </section> : null}

                {activeTab === "reminders" ? <section className="workspace-page-scroll reminder-dashboard-page">
          <div className="workspace-page-heading reminder-page-heading">
            <div><span className="workspace-eyebrow">{ui.reminders}</span><h1>{ui.remindersTitle}</h1><p>{ui.remindersIntro}</p></div>
            <button type="button" className="reminder-open-button" onClick={() => { setEditingReminderId(null); setReminderDraft(createReminderDraft()); setSelectedPrescriptionMedicine(""); setReminderModalOpen(true); setChatError(""); setStatusNotice(""); }}>＋ {reminderText.setReminder}</button>
          </div>

          <div className={`reminder-notification-banner ${notificationPermission !== "granted" ? "is-prompt" : ""}`}>
            <div className="reminder-banner-content">
              <span className="reminder-banner-bell">🔔</span>
              <span>
                {notificationPermission === "granted"
                  ? "Browser notifications are on. Keep this app open in a tab to receive reminders."
                  : "Enable browser notifications to receive alerts when your reminders are due."}
              </span>
            </div>
            {notificationPermission === "granted" ? (
              <button type="button" className="reminder-banner-test-btn" onClick={sendTestNotification}>
                Send test notification
              </button>
            ) : (
              <button type="button" className="reminder-banner-enable-btn" onClick={requestNotificationPermission}>
                Enable notifications
              </button>
            )}
          </div>

          <div className="reminder-dashboard-metrics">
            <article className="reminder-metric-card">
              <span>{selectedDateHeading}</span>
              <strong>{remindersTakenForSelectedDate} / {scheduledOccurrences.length} {reminderText.progress}</strong>
              <div className="reminder-progress-track">
                <span style={{ width: `${scheduledOccurrences.length ? (remindersTakenForSelectedDate / scheduledOccurrences.length) * 100 : 0}%` }} />
              </div>
            </article>
            <article className="reminder-metric-card reminder-next-card">
              <span>{reminderText.next}</span>
              {nextReminder ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px", marginTop: "2px" }}>
                  <strong style={{ fontSize: "16px", color: "#1f3a38" }}>{nextReminder.title}</strong>
                  <span style={{ fontSize: "12px", fontWeight: "750", color: nextReminder.snoozed ? "#4338ca" : "#147b68" }}>
                    {nextReminder.snoozed ? "Snoozed · " : ""}
                    {formatReminderTime(nextReminder.time, language)} · {formatReminderCountdown(nextReminder.nextAt, currentTime)}
                  </span>
                </div>
              ) : (
                <strong className="reminder-no-next">—</strong>
              )}
            </article>
          </div>

          <div className="reminder-section-heading">
            <h2>{selectedDateHeading}</h2>
            <div className="reminder-date-controls">
              <button type="button" onClick={() => setReminderDayOffset((value) => value - 1)} aria-label={reminderText.previousDay}>‹</button>
              <button type="button" className="reminder-today-button" onClick={() => setReminderDayOffset(0)}>
                {reminderDayOffset === 0 ? reminderText.showToday : formatReminderDate(reminderScheduleDate, language)}
              </button>
              <button type="button" onClick={() => setReminderDayOffset((value) => value + 1)} aria-label={reminderText.nextDay}>›</button>
            </div>
          </div>

          <div className="reminder-schedule-panel">
            {loadingReminders ? <div className="reminder-schedule-empty"><span className="loading-spinner" />{ui.loading}</div> : null}
            {!loadingReminders && scheduledOccurrences.length === 0 ? (
              <div className="reminder-schedule-empty">
                <span className="reminder-empty-icon">◷</span>
                <p>{reminderText.nothingScheduled}</p>
              </div>
            ) : null}
            {!loadingReminders && scheduledOccurrences.map((occurrence, index) => {
              const { reminder, time, date, status, snoozeUntil, title, category, dosage } = occurrence;
              const formattedTime = formatReminderTime(time, language);
              let snoozeLabel = "Snoozed";
              if (status === "snoozed" && snoozeUntil) {
                const sd = new Date(snoozeUntil);
                if (!Number.isNaN(sd.getTime())) {
                  const sh = String(sd.getHours()).padStart(2, "0");
                  const sm = String(sd.getMinutes()).padStart(2, "0");
                  snoozeLabel = `Snoozed · until ${formatReminderTime(`${sh}:${sm}`, language)}`;
                }
              }
              return (
                <article
                  className={`reminder-schedule-item ${status === "taken" ? "is-completed" : ""} ${status === "skipped" ? "is-skipped" : ""}`}
                  key={`schedule-${reminder.id}-${date}-${time}-${index}`}
                >
                  <div className="reminder-category-icon" aria-hidden="true">
                    {category === "appointment" ? "♙" : category === "test" ? "⚗" : category === "other" ? "◇" : "♧"}
                  </div>
                  <div className="reminder-schedule-info">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <strong style={{ fontSize: "13px" }}>{formattedTime}</strong>
                      <span className={`reminder-badge-${status}`}>
                        {status === "taken"
                          ? "Taken"
                          : status === "skipped"
                            ? "Skipped"
                            : status === "snoozed"
                              ? snoozeLabel
                              : "Upcoming"}
                      </span>
                    </div>
                    <div style={{ fontWeight: "750", color: "#1e3b38", fontSize: "14px", marginTop: "2px" }}>
                      {title}
                    </div>
                    {dosage ? <div style={{ color: "#687d7b", fontSize: "11px", marginTop: "1px" }}>{dosage}</div> : null}
                  </div>
                  <div className="reminder-schedule-item-actions">
                    {status === "upcoming" || status === "snoozed" ? (
                      <>
                        <button
                          type="button"
                          className="reminder-action-skip-btn"
                          onClick={() => skipReminder(reminder, date, time)}
                          title="Skip this dose"
                        >
                          ▷| Skip
                        </button>
                        <button
                          type="button"
                          className="reminder-action-take-btn"
                          onClick={() => takeReminder(reminder, date, time)}
                          title="Mark as taken"
                        >
                          ✓ Mark as taken
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="reminder-action-undo-btn"
                        onClick={() => undoReminder(reminder, date, time)}
                        title="Undo action"
                      >
                        Undo
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="reminder-section-heading all-reminders-heading">
            <h2>{reminderText.allReminders}</h2>
          </div>
          {loadingReminders ? null : reminders.length === 0 ? (
            <div className="workspace-empty-state reminder-list-empty">
              <span className="workspace-empty-icon">◷</span>
              <h2>{ui.noReminders}</h2>
            </div>
          ) : null}
          <div className="workspace-reminder-list">
            {reminders.map((reminder) => {
              const metadata = parseReminderNotes(reminder.notes);
              const times = reminderTimes(reminder);
              const selectedDayLabels = (metadata.specificDays || []).map(
                (day) => reminderText.weekdays.find(([id]) => id === day)?.[1] || day
              );
              const repeatLabel =
                metadata.repeatMode === "daily"
                  ? "Every day"
                  : metadata.repeatMode === "specific"
                  ? `Specific days${selectedDayLabels.length ? ` · ${selectedDayLabels.join(", ")}` : ""}`
                  : "Once";
              const userNotes = metadata.userNotes || metadata.dosage || "";
              const enabled = isReminderEnabled(reminder);
              const startDate = metadata.startDate || String(reminder.dueAt || "").slice(0, 10);
              const dateLabel = formatReminderDateWithWeekday(startDate, language);
              const timeLabel = times.map((time) => formatReminderTime(time, language)).join(", ");
              const detailLine = userNotes;
              const scheduleLine = `${repeatLabel} · ${metadata.repeatMode === "once" ? dateLabel : ""}${timeLabel ? ` ${timeLabel}` : ""}${metadata.endDate ? ` · until ${formatReminderDate(metadata.endDate, language)}` : ""}`;

              const occ = getReminderNextOccurrence(reminder, currentTime);
              let nextStatusLine = "No upcoming time";
              if (reminder.completed && metadata.repeatMode === "once") {
                nextStatusLine = "Completed";
              } else if (occ) {
                nextStatusLine = `${occ.snoozed ? "Snoozed · " : ""}Next ${formatReminderTime(occ.time, language)} · ${formatReminderCountdown(occ.nextAt, currentTime)}`;
              }

              return (
                <article
                  className={`workspace-reminder-card ${reminder.completed ? "is-completed" : ""} ${!enabled ? "is-disabled" : ""}`}
                  key={reminder.id}
                >
                  <div className="reminder-category-icon" aria-hidden="true">
                    {metadata.category === "appointment" ? "♙" : metadata.category === "test" ? "⚗" : metadata.category === "other" ? "◇" : "♧"}
                  </div>
                  <div className="workspace-reminder-info">
                    <div className="reminder-card-title-line">
                      <h3>{reminder.title}</h3>
                    </div>
                    {detailLine ? <p className="reminder-card-details">{detailLine}</p> : null}
                    <p className="reminder-card-repeat">{scheduleLine}</p>
                    <div className="reminder-card-status-row">
                      <span className={`reminder-state ${reminder.completed ? "is-done" : ""}`} style={{ color: occ ? "#147b68" : "#879594", fontWeight: occ ? "750" : "600" }}>
                        {nextStatusLine}
                      </span>
                    </div>
                  </div>
                  <div className="reminder-card-actions">
                    <button
                      type="button"
                      className={`reminder-toggle ${enabled ? "is-enabled" : ""}`}
                      role="switch"
                      aria-checked={enabled}
                      aria-label={enabled ? reminderText.enabled : reminderText.disabled}
                      title={enabled ? reminderText.enabled : reminderText.disabled}
                      onClick={() => setReminderEnabled(reminder)}
                    >
                      <span />
                    </button>
                    <div className="reminder-card-icon-actions">
                      <button
                        type="button"
                        className="reminder-icon-action"
                        onClick={() => openEditReminder(reminder)}
                        title={reminderText.edit}
                        aria-label={reminderText.edit}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
                      </button>
                      <button
                        type="button"
                        className="reminder-icon-action quiet-danger"
                        onClick={() => deleteReminder(reminder)}
                        title={ui.delete}
                        aria-label={ui.delete}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 10v6M14 10v6"/></svg>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {reminderModalOpen ? <div className="reminder-modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReminderModalOpen(false); }}>
            <form className="reminder-modal" role="dialog" aria-modal="true" aria-label={reminderText.setReminder} onSubmit={saveReminder}>
              <header className="reminder-modal-header"><div><span className="workspace-eyebrow">{ui.reminders}</span><h2>{editingReminderId ? reminderText.editReminder : reminderText.setReminder}</h2></div><button type="button" className="reminder-modal-close" onClick={() => setReminderModalOpen(false)} aria-label={ui.close}>×</button></header>
              <div className="reminder-modal-scroll">
                <section className="reminder-prescription-box"><label>{reminderText.fillPrescription}<select value={selectedPrescriptionMedicine} onChange={(event) => { const value = event.target.value; setSelectedPrescriptionMedicine(value); if (value === "__custom__") { setReminderDraft((current) => ({ ...current, title: "", category: "medicine", notes: "" })); return; } const selected = medicineSuggestions.find((item) => item.key === value); if (selected) setReminderDraft((current) => ({ ...current, title: selected.name, category: "medicine", notes: selected.instructions ? selected.instructions.slice(0, 160) : current.notes })); }}><option value="">{reminderText.chooseMedicine}</option><option value="__custom__">{reminderText.customOption}</option>{medicineSuggestions.map((medicine) => <option value={medicine.key} key={medicine.key}>{medicine.name} · {medicine.documentName}</option>)}</select></label><small>{medicineSuggestions.length === 0 ? `${reminderText.noMedicineFound}. ` : `${medicineSuggestions.length} ${reminderText.uniqueMedicineOptions} `}{reminderText.prescriptionHelp} {documents.some((item) => ["pending", "processing"].includes(item.processingStatus)) ? ui.processingLabel : ""}</small></section>

                <div className="reminder-modal-field"><span className="reminder-field-label">{reminderText.type}</span><div className="reminder-type-grid">
                  {[{ id: "medicine", icon: "♧", label: reminderText.medicine }, { id: "appointment", icon: "♙", label: reminderText.appointment }, { id: "test", icon: "⚗", label: reminderText.test }, { id: "other", icon: "♧", label: reminderText.other }].map((type) => <button type="button" key={type.id} className={`reminder-type-option ${reminderDraft.category === type.id ? "is-selected" : ""}`} onClick={() => setReminderDraft((current) => ({ ...current, category: type.id, repeatMode: type.id === "medicine" ? current.repeatMode : (current.repeatMode === "daily" ? "once" : current.repeatMode) }))}><span>{type.icon}</span>{type.label}</button>)}
                </div></div>

                <label className="reminder-modal-label"><span>{reminderDraft.category === "medicine" ? reminderText.medicineName : reminderDraft.category === "appointment" ? reminderText.appointmentName : reminderDraft.category === "test" ? reminderText.testName : reminderText.otherName}</span><input value={reminderDraft.title} maxLength={150} required onChange={(event) => setReminderDraft((current) => ({ ...current, title: event.target.value }))} placeholder={reminderDraft.category === "medicine" ? "e.g. Paracetamol 650" : reminderDraft.category === "appointment" ? "e.g. Doctor appointment" : reminderDraft.category === "test" ? "e.g. Blood test" : reminderText.otherName} /></label>

                <div className="reminder-modal-field"><span className="reminder-field-label">{reminderText.repeat}</span><div className="reminder-repeat-switch">
                  {[{ id: "once", label: reminderText.once }, { id: "daily", label: reminderText.daily }, { id: "specific", label: reminderText.specific }].map((option) => <button type="button" key={option.id} className={reminderDraft.repeatMode === option.id ? "is-selected" : ""} onClick={() => setReminderDraft((current) => ({ ...current, repeatMode: option.id }))}>{option.label}</button>)}
                </div></div>

                {reminderDraft.repeatMode === "specific" ? <div className="reminder-weekdays">{reminderText.weekdays.map(([id, label]) => <button type="button" key={id} className={reminderDraft.specificDays.includes(id) ? "is-selected" : ""} onClick={() => toggleReminderDay(id)}>{label}</button>)}</div> : null}

                <div className="reminder-modal-field"><div className="reminder-times-heading"><span className="reminder-field-label">{reminderText.times}</span><button type="button" className="reminder-add-time" disabled={reminderDraft.times.length >= 5} onClick={() => addReminderTime()}>{reminderDraft.times.length >= 5 ? "✓" : "+"} {reminderText.addTime}</button></div>
                  <div className="reminder-times-list">{reminderDraft.times.map((time, index) => <div className="reminder-time-chip" key={`${index}-${time}`}><label className="reminder-custom-time-label"><span>{reminderText.times} {index + 1}</span><input className="reminder-time-input" type="time" aria-label={`${reminderText.times} ${index + 1}`} value={time} required onChange={(event) => updateReminderTime(index, event.target.value)} /></label>{reminderDraft.times.length > 1 ? <button type="button" onClick={() => setReminderDraft((current) => ({ ...current, times: current.times.filter((_, timeIndex) => timeIndex !== index) }))} aria-label="Remove time">×</button> : null}</div>)}</div>
                  <div className="reminder-common-times">{[{ value: "08:00", label: reminderText.morning }, { value: "13:00", label: reminderText.afternoon }, { value: "21:00", label: reminderText.night }].map((item) => <button type="button" key={item.value} disabled={reminderDraft.times.filter(Boolean).includes(item.value) || reminderDraft.times.filter(Boolean).length >= 5} onClick={() => addReminderTime(item.value)}>＋ {item.label}</button>)}</div><small className="reminder-time-help">{reminderText.customTimeHelp}</small>
                </div>

                <div className="reminder-date-grid"><label className="reminder-modal-label"><span>{reminderText.startDate}</span><input type="date" value={reminderDraft.startDate} min={reminderLocalDate()} required onChange={(event) => setReminderDraft((current) => ({ ...current, startDate: event.target.value }))} /></label><label className="reminder-modal-label"><span>{reminderText.endDate}</span><input type="date" value={reminderDraft.endDate} min={reminderDraft.startDate || reminderLocalDate()} onChange={(event) => setReminderDraft((current) => ({ ...current, endDate: event.target.value }))} /></label></div>
                <label className="reminder-modal-label"><span>{reminderDraft.category === "medicine" ? (reminderText.customTiming || reminderText.notes) : reminderText.notes}</span><textarea value={reminderDraft.notes} maxLength={160} rows={2} onChange={(event) => setReminderDraft((current) => ({ ...current, notes: event.target.value }))} placeholder={reminderText.notesPlaceholder} /></label>
                {reminderDraft.repeatMode === "specific" && reminderDraft.specificDays.length === 0 ? <p className="reminder-form-hint">{reminderText.chooseAtLeastOneDay || "Choose at least one day."}</p> : null}
              </div>
              <footer className="reminder-modal-footer"><button type="button" className="workspace-secondary-button" onClick={() => setReminderModalOpen(false)}>{reminderText.cancel}</button><button type="submit" className="reminder-save-button" disabled={savingReminder}>{savingReminder ? ui.loading : `✓ ${editingReminderId ? (reminderText.update || "Update reminder") : reminderText.save}`}</button></footer>
            </form>
          </div> : null}
        </section> : null}


        {activeTab === "emergency" ? <section className="workspace-page-scroll emergency-page emergency-page-full">
          <div className="emergency-page-heading">
            <div><span className="workspace-eyebrow">{ui.emergencyTip}</span><h1>{emergencyUi.title}</h1><p>{emergencyUi.subtitle}</p></div>
          </div>

          <section className="emergency-hero emergency-hero-wide" aria-labelledby="emergency-urgent-title">
            <div className="emergency-hero-copy"><span className="emergency-hero-icon" aria-hidden="true">♧</span><div>
              <span className="emergency-hero-eyebrow">{emergencyUi.immediate}</span>
              <h2 id="emergency-urgent-title">{emergencyUi.urgentTitle}</h2>
              <p>{emergencyUi.urgentBody}</p>
            </div></div>
            <div className="emergency-hero-actions"><a href="tel:108" className="emergency-call-button emergency-call-primary">☎ {emergencyUi.callAmbulance}</a><button type="button" className="emergency-location-share" onClick={locateEmergencyUser}>⌖ {emergencyUi.shareLocation}</button><a href="tel:112" className="emergency-national-number">{emergencyUi.nationalCall}</a></div>
          </section>

          <section className="emergency-section" aria-labelledby="emergency-helplines-heading">
            <div className="emergency-section-heading"><div><h2 id="emergency-helplines-heading">{emergencyUi.helplinesTitle}</h2></div></div>
            <div className="emergency-helpline-grid">{emergencyUi.helplines.map((line) => <article className={`emergency-helpline-card tone-${line.tone}`} key={`${line.number}-${line.title}`}>
              <div className="emergency-helpline-icon" aria-hidden="true">{line.icon}</div><div className="emergency-helpline-copy"><span>{line.eyebrow}</span><h3>{line.title}</h3><strong>{line.number}</strong><p>{line.detail}</p></div><a className="emergency-helpline-call" href={`tel:${line.number}`}>☎ <span>{emergencyUi.call}</span></a>
            </article>)}</div>
          </section>

          <section className="emergency-section emergency-nearby-section" aria-labelledby="emergency-nearby-heading">
            <div className="emergency-section-heading emergency-nearby-heading"><div><h2 id="emergency-nearby-heading"><span aria-hidden="true">⌖</span> {emergencyUi.nearbyTitle}</h2><p>{emergencyUi.nearbySubtitle}</p></div>
              {emergencyLocation?.label ? <span className="emergency-location-pill">⌖ {emergencyUi.readyLocation}: {emergencyLocation.label}</span> : null}
            </div>
            <form className="emergency-location-search" onSubmit={searchEmergencyPlace}>
              <label className="emergency-search-field"><span aria-hidden="true">⌕</span><input value={emergencySearch} onChange={(event) => setEmergencySearch(event.target.value)} placeholder={emergencyUi.searchPlaceholder} aria-label={emergencyUi.searchPlaceholder} /></label>
              <button type="submit" className="emergency-search-button" disabled={emergencyLocationStatus === "locating"}>{emergencyUi.search}</button>
              <button type="button" className="emergency-use-location-button" onClick={locateEmergencyUser} disabled={emergencyLocationStatus === "locating"}>{emergencyLocationStatus === "locating" ? <><span className="loading-spinner emergency-inline-spinner" />{emergencyUi.locating}</> : <>⌖ {emergencyUi.useLocation}</>}</button>
            </form>
            {!emergencyLocation && emergencyLocationStatus === "idle" ? <p className="emergency-location-hint">{emergencyUi.locationPrompt}</p> : null}
            {emergencyPlacesError ? <p className="emergency-location-error" role="status">{emergencyPlacesError}</p> : null}
            {emergencyPlacesLoading ? <p className="emergency-location-loading" role="status"><span className="loading-spinner" />{emergencyUi.loadingPlaces}</p> : null}
            {emergencyLocation ? <div className="emergency-nearby-filters" role="group" aria-label={emergencyUi.nearbyTitle}>
              {[{ id: "all", label: emergencyUi.all }, { id: "hospital", label: emergencyUi.hospitals }, { id: "clinic", label: emergencyUi.clinics }, { id: "pharmacy", label: emergencyUi.pharmacies }, { id: "emergency", label: emergencyUi.emergencyOnly }].map((filter) => <button key={filter.id} type="button" className={emergencyFilter === filter.id ? "is-selected" : ""} onClick={() => setEmergencyFilter(filter.id)}>{filter.label}{filter.id === "all" ? ` (${emergencyPlaces.length})` : filter.id === "emergency" ? ` (${emergencyPlaces.filter((place) => place.isEmergency).length})` : ` (${emergencyPlaces.filter((place) => place.category === filter.id).length})`}</button>)}
            </div> : null}
            <div className="emergency-nearby-layout">
              <div className="emergency-facility-list">
                {filteredEmergencyPlaces.map((place) => {
                  const directionsUrl = `https://www.google.com/maps/dir/?api=1&${emergencyLocation ? `origin=${encodeURIComponent(`${emergencyLocation.lat},${emergencyLocation.lon}`)}&` : ""}destination=${encodeURIComponent(`${place.lat},${place.lon}`)}&travelmode=driving`;
                  const mapUrl = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=17/${place.lat}/${place.lon}`;
                  const placeType = place.category === "hospital" ? emergencyUi.hospitals : place.category === "pharmacy" ? emergencyUi.pharmacies : emergencyUi.clinics;
                  return <article className="emergency-facility-card" key={place.id}>
                    <div className={`emergency-facility-icon facility-${place.category}`} aria-hidden="true">{place.category === "hospital" ? "✚" : place.category === "pharmacy" ? "♧" : "⚕"}</div>
                    <div className="emergency-facility-details"><div className="emergency-facility-title-row"><h3>{place.name}</h3><strong>{place.distanceLabel}</strong></div><span className="emergency-facility-type">{placeType}{place.isEmergency ? ` · ${emergencyUi.emergencyOnly}` : ""}</span><p>{place.address}</p>{place.phone ? <a className="emergency-facility-phone" href={`tel:${String(place.phone).replace(/[^+\d,;]/g, "")}`}>☎ {place.phone}</a> : null}<div className="emergency-facility-actions"><a href={directionsUrl} target="_blank" rel="noreferrer">➤ {emergencyUi.directions}</a><a href={mapUrl} target="_blank" rel="noreferrer">⌖ {emergencyUi.map}</a><button type="button" className="emergency-facility-reminder-btn" onClick={() => openReminderForPlace(place)}>⏰ {reminderText.setReminder || "Set reminder"}</button></div></div>
                  </article>;
                })}
                {emergencyLocation && !emergencyPlacesLoading && !emergencyPlacesError && filteredEmergencyPlaces.length === 0 ? <div className="emergency-facility-empty">{emergencyUi.noResults}</div> : null}
              </div>
              <div className="emergency-map-column">
                {emergencyLocation ? <><div ref={emergencyMapElementRef} className="emergency-leaflet-map" role="application" aria-label={emergencyUi.nearbyTitle} /><a className="emergency-map-open-link" href={emergencyGoogleMapsUrl} target="_blank" rel="noreferrer">↗ {emergencyUi.mapLink} · Google Maps</a></> : <div className="emergency-map-placeholder"><span aria-hidden="true">⌖</span><p>{emergencyUi.mapPrompt}</p></div>}
                <p className="emergency-map-attribution">{emergencyUi.dataAttribution}</p>
              </div>
            </div>
          </section>

          <section className="emergency-section emergency-first-aid-section" aria-labelledby="emergency-first-aid-heading">
            <div className="emergency-section-heading"><div><h2 id="emergency-first-aid-heading">{emergencyUi.firstAidTitle}</h2><p>{emergencyUi.firstAidSubtitle}</p></div></div>
            <div className="emergency-first-aid-topic-list" role="tablist" aria-label={emergencyUi.firstAidTitle}>
              {["bleeding", "heart", "burns", "stroke", "choking", "fracture", "snake", "heatstroke", "poisoning", "animal"].map((id) => { const guide = firstAidLanguageGuides[id]; return <button key={id} type="button" role="tab" aria-selected={selectedFirstAid === id} className={selectedFirstAid === id ? "is-selected" : ""} onClick={() => { setSelectedFirstAid(id); setEmergencyGuidanceNotice(""); stopEmergencySpeech(); }}>{guide.title}</button>; })}
            </div>
            <article className="emergency-first-aid-card" role="tabpanel">
              <header className="emergency-first-aid-header"><span className="emergency-first-aid-heart" aria-hidden="true">♡</span><div><h3>{activeFirstAidGuide.title}</h3><p>{activeFirstAidGuide.severity}</p></div><div className="emergency-first-aid-actions"><button type="button" onClick={speakFirstAidGuide} disabled={emergencySpeaking}>◖)) {emergencyUi.listen}</button>{emergencySpeaking ? <button type="button" onClick={stopEmergencySpeech}>■ {emergencyUi.stopListening}</button> : null}<button type="button" onClick={explainFirstAidInChat}>文 {emergencyUi.explainLanguage}</button></div></header>
              <div className="emergency-first-aid-alert"><strong>{emergencyUi.whenGetHelp}:</strong> {activeFirstAidGuide.when}</div>
              <ol className="emergency-first-aid-steps">{activeFirstAidGuide.steps.map((step, index) => <li key={`${selectedFirstAid}-${index}`}><span>{index + 1}</span><p>{step}</p></li>)}</ol>
              <div className="emergency-first-aid-do-not"><strong>⚠ {emergencyUi.doNot}</strong><ul>{activeFirstAidGuide.dont.map((item, index) => <li key={`${selectedFirstAid}-dont-${index}`}>{item}</li>)}</ul></div>
              {emergencyGuidanceNotice ? <p className="emergency-guidance-notice" role="status">{emergencyGuidanceNotice}</p> : null}
              <p className="emergency-guidance-disclaimer">{emergencyUi.guidanceDisclaimer}</p>
            </article>
          </section>
        </section> : null}

        {activeTab === "profile" ? <section className="workspace-page-scroll profile-page">
          <div className="workspace-page-heading"><div><span className="workspace-eyebrow">{ui.profile}</span><h1>{ui.profileTitle}</h1><p>{ui.profileIntro}</p></div></div>
          <div className="profile-dashboard-layout">
            <div className="profile-card">
              <div className="profile-large-avatar">{String(patient.firstName || "P").charAt(0).toUpperCase()}</div>
              <div><h2>{patient.firstName} {patient.lastName}</h2><p>{patient.email}</p></div>
              <span className="profile-account-badge">{ui.signedIn}</span>
              <dl>
                <div><dt>{ui.name}</dt><dd>{patient.firstName} {patient.lastName}</dd></div>
                <div><dt>{ui.email}</dt><dd>{patient.email}</dd></div>
                <div><dt>{ui.gender}</dt><dd>{patient.gender === "male" ? content[language].male : patient.gender === "female" ? content[language].female : patient.gender === "other" ? content[language].other : "—"}</dd></div>
                <div><dt>{ui.condition}</dt><dd>{patient.medicalCondition || "—"}</dd></div>
              </dl>
              <button type="button" className="workspace-secondary-button" onClick={onLogout}>{ui.logout}</button>
            </div>

            <div className="profile-overview-card">
              <div className="profile-overview-header">
                <div>
                  <span className="workspace-eyebrow">PATIENT DASHBOARD</span>
                  <h3>Health Overview & Activity</h3>
                </div>
                <span className="profile-overview-shield">🛡️ Verified Account</span>
              </div>
              
              <div className="profile-stats-grid">
                <div className="profile-stat-box" role="button" tabIndex={0} onClick={() => setActiveTab("documents")}>
                  <div className="profile-stat-icon">📄</div>
                  <div className="profile-stat-content">
                    <span className="profile-stat-val">{documents.length}</span>
                    <span className="profile-stat-tag">Medical Documents</span>
                  </div>
                  <span className="profile-stat-link">View records →</span>
                </div>

                <div className="profile-stat-box" role="button" tabIndex={0} onClick={() => setActiveTab("reminders")}>
                  <div className="profile-stat-icon">⏰</div>
                  <div className="profile-stat-content">
                    <span className="profile-stat-val">{reminders.filter(r => r.active !== false).length}</span>
                    <span className="profile-stat-tag">Active Reminders</span>
                  </div>
                  <span className="profile-stat-link">View schedule →</span>
                </div>

                <div className="profile-stat-box" role="button" tabIndex={0} onClick={() => setActiveTab("emergency")}>
                  <div className="profile-stat-icon">🚑</div>
                  <div className="profile-stat-content">
                    <span className="profile-stat-val">108 / 112</span>
                    <span className="profile-stat-tag">Emergency Direct</span>
                  </div>
                  <span className="profile-stat-link">First aid & Care →</span>
                </div>

                <div className="profile-stat-box">
                  <div className="profile-stat-icon">🌐</div>
                  <div className="profile-stat-content">
                    <span className="profile-stat-val" style={{ textTransform: "capitalize" }}>{language}</span>
                    <span className="profile-stat-tag">Active Language</span>
                  </div>
                  <span className="profile-stat-sub">AI Multilingual Ready</span>
                </div>
              </div>

              <div className="profile-shortcuts-box">
                <h4>Quick Healthcare Shortcuts</h4>
                <div className="profile-shortcuts-list">
                  <button type="button" className="profile-shortcut-pill" onClick={() => setActiveTab("chat")}>
                    💬 Ask AI about symptoms or prescriptions
                  </button>
                  <button type="button" className="profile-shortcut-pill" onClick={() => setActiveTab("reminders")}>
                    💊 Manage medicine doses and timetable
                  </button>
                  <button type="button" className="profile-shortcut-pill" onClick={() => setActiveTab("emergency")}>
                    🏥 Find nearest hospitals & emergency support
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section> : null}

        {documentDetails ? <div className="document-detail-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDocumentDetails(null); }}>
          <section className="document-detail-modal" role="dialog" aria-modal="true" aria-label={documentDetails.originalName}>
            <header className="document-detail-header"><div><span className="workspace-eyebrow">{ui.documents}</span><h2>{documentDetails.originalName}</h2></div><button type="button" onClick={() => setDocumentDetails(null)} aria-label={ui.close}>×</button></header>
            {loadingDocumentDetails ? <p className="document-detail-loading"><span className="loading-spinner" />{ui.processingLabel}</p> : null}
            <div className="document-detail-scroll">
              <section className="document-detail-section"><h3>{ui.summaryLabel}</h3>{documentDetails.summary ? <div className="document-detail-summary"><FormattedMessage content={documentDetails.summary} /></div> : <p>{["pending", "processing"].includes(documentDetails.processingStatus) ? ui.processingLabel : ui.noSummary}</p>}</section>
              {documentDetails.processingError ? <section className="document-detail-section"><h3>{ui.processingErrorLabel}</h3><p>{documentDetails.processingError}</p></section> : null}
              <section className="document-detail-section"><h3>{ui.extractedTextLabel}</h3>{documentDetails.extractedText ? <pre className="document-full-text">{documentDetails.extractedText}</pre> : <p>{["pending", "processing"].includes(documentDetails.processingStatus) ? ui.processingLabel : ui.noExtractedText}</p>}</section>
            </div>
            <footer className="document-detail-footer"><button type="button" className="workspace-secondary-button" onClick={() => setDocumentDetails(null)}>{ui.close}</button><button type="button" className="workspace-primary-button" onClick={() => askAboutDocument(documentDetails)}>{ui.askAbout}</button></footer>
          </section>
        </div> : null}

        {duePopup ? (
          <aside className="reminder-due-popup" role="alert" aria-live="assertive">
            <div className="reminder-due-popup-header">
              <div className="reminder-due-bell-box">
                <span className="reminder-due-bell-ring" />
                <span aria-hidden="true">🔔</span>
              </div>
              <div className="reminder-due-header-info">
                <span className="reminder-due-header-tag">TIME TO TAKE YOUR MEDICINE · {formatReminderTime(duePopup.time, language)}</span>
              </div>
              <button type="button" className="reminder-due-popup-close" onClick={() => setDuePopup(null)} aria-label="Close">×</button>
            </div>
            <div className="reminder-due-popup-body">
              <h3 className="reminder-due-title">{duePopup.title}</h3>
              {duePopup.dosage ? <p className="reminder-due-subtitle">{duePopup.dosage}</p> : null}
            </div>
            <div className="reminder-due-popup-footer">
              <button
                type="button"
                className="reminder-due-take-action"
                onClick={async () => {
                  await takeReminder(duePopup.reminder || { id: duePopup.id }, duePopup.date, duePopup.time);
                  setDuePopup(null);
                }}
              >
                ✓ Mark as taken
              </button>
              <button
                type="button"
                className="reminder-due-snooze-action"
                onClick={async () => {
                  await snoozeReminder(duePopup.id || duePopup.reminder?.id, 10, duePopup.time, duePopup.date);
                  setDuePopup(null);
                }}
              >
                ⏰ Snooze 10 min
              </button>
            </div>
          </aside>
        ) : null}
      </section>
    </main>
  );
}

const IMAGE_EXTENSIONS_FOR_UI = new Set([".png", ".jpg", ".jpeg", ".webp"]);


function App() {
  const [language, setLanguage] = useState(() => {
    try {
      const savedLanguage = window.localStorage.getItem("ahea-language");
      return supportedLanguages.includes(savedLanguage) ? savedLanguage : "en";
    } catch {
      return "en";
    }
  });
  const [isSignup, setIsSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [emailValue, setEmailValue] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("success");
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [patient, setPatient] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const t = content[language];
  const d = dashboardCopy[language];

  useEffect(() => {
    let active = true;
    apiRequest("/auth/me")
      .then((data) => {
        if (active && data.patient) setPatient(data.patient);
      })
      .catch(() => {
        // A 401 response simply means that no patient is currently signed in.
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.documentElement.lang = LANGUAGE_HTML_CODES[language] || "en";
    try {
      window.localStorage.setItem("ahea-language", language);
    } catch {
      // Language selection still works for this session if storage is blocked.
    }
  }, [language]);

  function handlePointerMove(event) {
    if (event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2))),
      y: Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / (rect.height / 2)))
    });
  }

  function showMessage(message, type = "success") {
    setNotice(message);
    setNoticeType(type);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const wasSignup = isSignup;
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") || "");

    if (password.length < 8) {
      showMessage(t.passwordTooShort, "error");
      return;
    }

    if (wasSignup) {
      const strongPassword =
        /[A-Z]/.test(password) &&
        /[a-z]/.test(password) &&
        /\d/.test(password) &&
        /[^A-Za-z0-9]/.test(password);

      if (!strongPassword) {
        showMessage(t.weakPassword, "error");
        return;
      }
      if (password !== String(formData.get("confirmPassword") || "")) {
        showMessage(t.mismatch, "error");
        return;
      }
    }

    setIsSubmitting(true);
    setNotice("");
    try {
      const payload = wasSignup
        ? {
            // These field names match the Flask API and SQLite schema.
            firstName: String(formData.get("firstName") || "").trim(),
            lastName: String(formData.get("lastName") || "").trim(),
            email: String(formData.get("email") || "").trim(),
            gender: String(formData.get("gender") || ""),
            medicalCondition: String(formData.get("medicalCondition") || "").trim(),
            password,
            confirmPassword: String(formData.get("confirmPassword") || ""),
          }
        : {
            email: String(formData.get("email") || "").trim(),
            password,
          };

      const result = await apiRequest(`/auth/${wasSignup ? "signup" : "login"}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (wasSignup) {
        // Account creation should not sign the patient in automatically.
        setPatient(null);
        setEmailValue(payload.email);
        setIsSignup(false);
        setPasswordValue("");
        setShowPassword(false);
        setShowConfirmPassword(false);
        showMessage(t.signupSuccess, "success");
      } else {
        if (!result.patient) throw new Error(d.genericError);
        setPatient(result.patient);
        setPasswordValue("");
        setShowPassword(false);
        setShowConfirmPassword(false);
        setNotice("");
      }
    } catch (error) {
      const raw = String(error?.message || "");
      const lower = raw.toLowerCase();
      let message = raw || d.genericError;
      if (lower.includes("failed to fetch") || lower.includes("networkerror")) message = d.apiOffline;
      else if (lower.includes("already exists")) message = d.duplicate;
      else if (lower.includes("incorrect email or password") || lower.includes("invalid email or password")) message = d.badCredentials;
      else if (lower.includes("passwords do not match")) message = t.mismatch;
      else if (lower.includes("at least 8 characters")) message = t.passwordTooShort;
      else if (lower.includes("valid email")) message = d.invalidEmail;
      else if (lower.includes("complete all fields") || lower.includes("required fields")) message = d.completeFields;
      else if (lower.includes("request failed")) message = d.genericError;
      showMessage(message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleForm() {
    setIsSignup((value) => !value);
    setNotice("");
    setPasswordValue("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  async function handleLogout() {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
        body: JSON.stringify({}),
      });
    } catch (error) {
      console.error("AI-Health Care Assistant logout request failed:", error);
    }
    setPatient(null);
    setIsSignup(false);
    setPasswordValue("");
    setNotice("");
  }

  if (checkingSession) {
    return <main className="medimax-loading"><span className="loading-spinner" />{dashboardCopy[language].loading}</main>;
  }

  if (patient) {
    return (
      <ChatWorkspace
        patient={patient}
        language={language}
        onLanguageChange={setLanguage}
        onLogout={handleLogout}
      />
    );
  }

  const pointerStyle = {
    "--move-x": `${pointer.x * -7}px`,
    "--move-y": `${pointer.y * -6}px`,
    "--rotate-x": `${pointer.y * -1.1}deg`,
    "--rotate-y": `${pointer.x * 1.25}deg`
  };

  return (
    <main className="medimax-page">
      <section
        className="hero-stage"
        id="home"
        style={pointerStyle}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setPointer({ x: 0, y: 0 })}
      >
        <div className="scene-background" aria-hidden="true">
          <img src={medimaxDoctor} alt="" className="doctor-art" />
        </div>
        <div className="scene-shade" aria-hidden="true" />
        <div className="scene-glow scene-glow-one" aria-hidden="true" />
        <div className="scene-glow scene-glow-two" aria-hidden="true" />

        <header className="site-header">
          <a className="brand" href="#home" aria-label="AI-Health Care Assistant home">
            <span className="brand-symbol"><span>✚</span></span>
            <span className="brand-copy"><strong>AI-Health Care Assistant</strong><small>{t.brandTag}</small></span>
          </a>

          <div className="header-actions">
            <label className="language-select-wrap">
              <span className="globe-icon" aria-hidden="true">◎</span>
              <span className="sr-only">{t.language}</span>
              <select aria-label={t.language} value={language} onChange={(event) => { setLanguage(event.target.value); setNotice(""); }}>
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="od">ଓଡ଼ିଆ</option>
              </select>
            </label>
            <button className={`header-login ${!isSignup ? "active" : ""}`} onClick={() => { setIsSignup(false); setNotice(""); setPasswordValue(""); setShowPassword(false); setShowConfirmPassword(false); }} type="button">{t.login}</button>
            <button className="header-signup" onClick={() => { setIsSignup(true); setNotice(""); setPasswordValue(""); setShowPassword(false); setShowConfirmPassword(false); }} type="button">{t.signUp}</button>
          </div>
        </header>

        <section className="hero-copy" id="about">
          <span className="hero-eyebrow"><i />{t.eyebrow}</span>
          <h1>{t.heroTitle}<span>{t.heroAccent}</span></h1>
          <p>{t.heroText}</p>
          <div className="copy-rule"><span /><b>♡</b><span /></div>
          <div className="copy-footnote"><span className="footnote-heart">♥</span><span>{t.bottom}</span></div>
        </section>

        <section className={`auth-panel ${isSignup ? "signup-mode" : ""}`} id="patient-portal" aria-label={isSignup ? t.createAccount : t.loginTitle}>
          <div className="auth-panel-topline"><span className="auth-status-dot" /><span>{isSignup ? t.createAccount : "AI-HEALTH CARE ASSISTANT"}</span><span className="secure-lock">▣</span></div>
          <div className="auth-emblem" aria-hidden="true"><span>♥</span><i /></div>
          <h2>{isSignup ? t.createAccount : t.loginTitle}</h2>
          <p className="auth-subtitle">{isSignup ? t.signupText || "Join us for a healthier tomorrow." : t.loginText}</p>

          <form className="auth-form" onSubmit={handleSubmit} key={isSignup ? "register" : "login"}>
            {isSignup && <div className="two-columns">
              <label className="input-field"><span>{t.firstName}</span><input name="firstName" autoComplete="given-name" placeholder={t.firstName} required /></label>
              <label className="input-field"><span>{t.lastName}</span><input name="lastName" autoComplete="family-name" placeholder={t.lastName} required /></label>
            </div>}
            {isSignup && <label className="input-field"><span>{t.gender}</span><select name="gender" defaultValue="" required><option value="" disabled>{t.chooseGender}</option><option value="male">{t.male}</option><option value="female">{t.female}</option><option value="other">{t.other}</option></select></label>}
            {isSignup && <label className="input-field"><span>{t.condition}</span><input name="medicalCondition" placeholder={t.conditionPlaceholder} /></label>}

            <label className="input-field"><span>{t.email}</span><span className="input-with-icon"><span aria-hidden="true">✉</span><input name="email" type="email" autoComplete="email" placeholder={t.emailPlaceholder} value={emailValue} onChange={(event) => setEmailValue(event.target.value)} required /></span></label>
            <label className="input-field">
              <span>{t.password}</span>
              <span className="input-with-icon">
                <span aria-hidden="true">♙</span>
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  minLength={8}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  placeholder={t.passwordPlaceholder}
                  value={passwordValue}
                  onChange={(event) => setPasswordValue(event.target.value)}
                  aria-describedby={isSignup ? "password-guidance" : "password-minimum"}
                  required
                />
                <button className="password-toggle" type="button" aria-label={showPassword ? t.passwordHide : t.passwordShow} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "◉" : "◎"}</button>
              </span>
            </label>

            {!isSignup && <p className="password-login-hint" id="password-minimum">{t.passwordMinimum}</p>}

            {isSignup && (
              <div className="password-guidance" id="password-guidance" aria-live="polite">
                <p>{t.passwordPolicy}</p>
                <ul>
                  <li className={passwordValue.length >= 8 ? "rule-met" : ""}>
                    <span aria-hidden="true">{passwordValue.length >= 8 ? "✓" : "○"}</span>{t.ruleLength}
                  </li>
                  <li className={/[A-Z]/.test(passwordValue) ? "rule-met" : ""}>
                    <span aria-hidden="true">{/[A-Z]/.test(passwordValue) ? "✓" : "○"}</span>{t.ruleUpper}
                  </li>
                  <li className={/[a-z]/.test(passwordValue) ? "rule-met" : ""}>
                    <span aria-hidden="true">{/[a-z]/.test(passwordValue) ? "✓" : "○"}</span>{t.ruleLower}
                  </li>
                  <li className={/\d/.test(passwordValue) ? "rule-met" : ""}>
                    <span aria-hidden="true">{/\d/.test(passwordValue) ? "✓" : "○"}</span>{t.ruleNumber}
                  </li>
                  <li className={/[^A-Za-z0-9]/.test(passwordValue) ? "rule-met" : ""}>
                    <span aria-hidden="true">{/[^A-Za-z0-9]/.test(passwordValue) ? "✓" : "○"}</span>{t.ruleSymbol}
                  </li>
                </ul>
              </div>
            )}

            {isSignup && <label className="input-field"><span>{t.confirmPassword}</span><span className="input-with-icon"><span aria-hidden="true">♙</span><input name="confirmPassword" type={showConfirmPassword ? "text" : "password"} minLength={8} autoComplete="new-password" placeholder={t.confirmPassword} required /><button className="password-toggle" type="button" aria-label={showConfirmPassword ? t.passwordHide : t.passwordShow} onClick={() => setShowConfirmPassword((value) => !value)}>{showConfirmPassword ? "◉" : "◎"}</button></span></label>}

            {!isSignup && <div className="forgot-row"><button type="button" onClick={() => showMessage(t.forgotDemo, "info")}>{t.forgot}</button></div>}
            <button className="primary-action" type="submit" disabled={isSubmitting}><span>{isSubmitting ? (language === "hi" ? "कृपया प्रतीक्षा करें…" : language === "od" ? "ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ…" : language === "te" ? "దయచేసి వేచి ఉండండి…" : "Please wait…") : (isSignup ? t.createAccount : t.login)}</span><b aria-hidden="true">→</b></button>
          </form>

          {notice && <p className={`form-notice ${noticeType}`} role={noticeType === "error" ? "alert" : "status"}>{notice}</p>}

          {!isSignup && <>
            <div className="social-divider"><span /> <small>{t.or}</small> <span /></div>
            <div className="social-options">
              <button type="button" aria-label="Google sign in" onClick={() => showMessage(t.socialDemo, "info")}><b className="google-g">G</b></button>
              <button type="button" aria-label="Apple sign in" onClick={() => showMessage(t.socialDemo, "info")}><b>●</b></button>
              <button type="button" aria-label="Facebook sign in" onClick={() => showMessage(t.socialDemo, "info")}><b className="facebook-f">f</b></button>
            </div>
          </>}

          <p className="switch-auth">{isSignup ? t.haveAccount : t.noAccount}<button type="button" onClick={toggleForm}>{isSignup ? t.login : t.signUp}</button></p>
          <div className="panel-trust"><span>✓</span><small>{t.secureText || "Your information is treated with care."}</small></div>
        </section>

        <aside className="trust-stack" id="services" aria-label="Healthcare benefits">
          <article className="trust-card trust-shield"><span className="trust-icon">✚</span><div><strong>{t.secureTitle}</strong><small>{t.secureText}</small></div></article>
          <article className="trust-card trust-clock"><span className="trust-icon">◷</span><div><strong>{t.accessTitle}</strong><small>{t.accessText}</small></div></article>
          <article className="trust-card trust-heart"><span className="trust-icon">♥</span><div><strong>{t.trustedTitle}</strong><small>{t.trustedText}</small></div></article>
        </aside>
      </section>
      <footer className="page-footer" id="contact"><span>✚ AI-Health Care Assistant</span><span>{t.secureText}</span><span>{t.language}: English · हिन्दी · ଓଡ଼ିଆ </span></footer>
    </main>
  );
}

export default App;
