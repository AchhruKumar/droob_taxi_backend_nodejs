// const ARABIC_LETTERS = "ابجدرسصطعقكلمنهوي";

// const EN_TO_AR = {
//   A: "ا", B: "ب", J: "ج", D: "د", R: "ر",
//   S: "س", X: "ص", T: "ط", E: "ع",
//   G: "ق", K: "ك", L: "ل", Z: "م",
//   N: "ن", H: "ه", U: "و", V: "ي",
// };

const EN_TO_AR = {
  A: "ا",
  B: "ب",
  J: "ح",
  D: "د",
  R: "ر",
  S: "س",
  X: "ص",
  T: "ط",
  E: "ع",
  G: "ق",
  K: "ك",
  L: "ل",
  Z: "م",
  N: "ن",
  H: "ه",
  U: "و",
  V: "ى"
};


// const ALLOWED_ARABIC_SET = new Set(Object.values(EN_TO_AR));
const ALLOWED_ARABIC_SET = new Set([
  ...Object.values(EN_TO_AR),
]);


const ARABIC_DIGIT_MAP = {
  "٠": "0","١": "1","٢": "2","٣": "3","٤": "4",
  "٥": "5","٦": "6","٧": "7","٨": "8","٩": "9",
};

const ENGLISH_LETTERS_REGEX = /[A-Z]/gi;
const ARABIC_DIGITS_REGEX = /[٠-٩]/g;
const DIGITS_REGEX = /[0-9]/g;
const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/g;

function normalizePlateInput(value = "") {
  return value
    .toUpperCase()
    // English → Arabic letters
    .replace(ENGLISH_LETTERS_REGEX, ch => EN_TO_AR[ch] || "")
    // Arabic digits → Western digits
    .replace(ARABIC_DIGITS_REGEX, d => ARABIC_DIGIT_MAP[d]);
}

function parseSaudiPlate(value) {
  const normalized = normalizePlateInput(value);

  const arabicChars = normalized.match(ARABIC_CHAR_REGEX) || [];
  const digits = normalized.match(DIGITS_REGEX) || [];

  console.log('arabicChars : ', arabicChars)
  console.log('digits : ', digits)

    // ❌ Enforce limits
  if (arabicChars.length !== 3){
    console.log('arabicChars.length !== 3',arabicChars.length , arabicChars.length !== 3)
    return null;
  };

  // ❌ Reject invalid Arabic letters
for (const ch of arabicChars) {
  if (!ALLOWED_ARABIC_SET.has(ch)) {
    console.log('!ALLOWED_ARABIC_SET.has(ch)',!ALLOWED_ARABIC_SET.has(ch),ch)
    return null; // ❌ invalid plate letter
  }
}


  if (digits.length < 1 || digits.length > 4){
    console.log('digits.length < 1 || digits.length > 4',digits.length,digits.length < 1 || digits.length > 4)
    return null;
  } ;

  return {
    letters: arabicChars,
    number: digits.join(""),
    normalized: `${arabicChars.join("")}${digits.join("")}`,
  };
}

export { parseSaudiPlate }