package com.jenix.cap.faceliveness

/**
 * On-screen guidance for the face screen, per language (Guard Patrol fork).
 * The app passes `language` ("en" | "hi"); anything else falls back to English.
 * Hindi lines are listed in HINDI_STRINGS.md (face screen section) for review.
 */
internal object FaceText {
    private val EN = mapOf(
        "tipCloser" to "Come a little closer to the camera",
        "tipBlink" to "Blink once and hold still",
        "tipEyeLevel" to "Hold the phone at eye level",
        "tipLight" to "Face the light, avoid bright light behind you",
        "lookBlink" to "Look at the oval and blink your eyes, please 👀",
        "comeCloser" to "Come closer to the camera",
        "moveAway" to "Move the phone a little away",
        "keepInside" to "Keep your face inside the oval",
        "lookStraight" to "Look straight at the camera",
        "eyesOpen" to "Keep your eyes open",
        "noFace" to "No face detected — look at the camera",
        "checking" to "Checking… hold still",
        "oneMoreBlink" to "Great! One more blink 😊",
        "lightBlink" to "Face the light so we can see your eyes, then blink",
        "closeFully" to "Close your eyes fully, then open them",
        "greatHold" to "Great. Look straight at the camera and hold still",
        "holdStill" to "Hold still…",
        "matched" to "Face matched ✓",
        "oneMore" to "One more, please. Look straight at the camera",
        "captured" to "Face ID captured ✓",
        "progress" to "Good, {i} of {n}. Hold still…",
    )
    private val HI = mapOf(
        "tipCloser" to "कैमरे के थोड़ा पास आएं",
        "tipBlink" to "एक बार पलक झपकाएं और स्थिर रहें",
        "tipEyeLevel" to "फ़ोन को आंखों की ऊंचाई पर रखें",
        "tipLight" to "रोशनी की ओर मुंह करें, पीछे तेज़ रोशनी न हो",
        "lookBlink" to "ओवल में देखें और पलक झपकाएं 👀",
        "comeCloser" to "कैमरे के पास आएं",
        "moveAway" to "फ़ोन थोड़ा दूर करें",
        "keepInside" to "चेहरा ओवल के अंदर रखें",
        "lookStraight" to "सीधे कैमरे में देखें",
        "eyesOpen" to "आंखें खुली रखें",
        "noFace" to "चेहरा नहीं दिखा — कैमरे में देखें",
        "checking" to "जांच हो रही है… स्थिर रहें",
        "oneMoreBlink" to "बहुत अच्छे! एक बार और पलक झपकाएं 😊",
        "lightBlink" to "रोशनी की ओर मुंह करें ताकि आंखें दिखें, फिर पलक झपकाएं",
        "closeFully" to "आंखें पूरी बंद करें, फिर खोलें",
        "greatHold" to "बहुत अच्छे। सीधे कैमरे में देखें और स्थिर रहें",
        "holdStill" to "स्थिर रहें…",
        "matched" to "चेहरा मिल गया ✓",
        "oneMore" to "एक बार और। सीधे कैमरे में देखें",
        "captured" to "चेहरा दर्ज हो गया ✓",
        "progress" to "बढ़िया, {n} में से {i}। स्थिर रहें…",
    )
    val HI_LINES: Map<String, String> get() = HI

    fun get(lang: String, key: String, vararg kv: Pair<String, Any>): String {
        var s = (if (lang == "hi") HI[key] else null) ?: EN[key] ?: key
        for ((k, v) in kv) s = s.replace("{$k}", v.toString())
        return s
    }
}
