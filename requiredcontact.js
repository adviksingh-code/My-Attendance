// requiredcontact.js
// Makes Email and WhatsApp number compulsory for student sign-up.
// Load this AFTER app.js and lpu.js in index.html:
//   <script src="requiredcontact.js?v=1"></script>

// Set to true if you want to accept only @gmail.com addresses
const GMAIL_ONLY = false;

(function () {
  const original = window.doSignup;
  if (typeof original !== "function") {
    console.warn("requiredcontact.js: doSignup() not found. Load this file after app.js.");
    return;
  }

  window.doSignup = function () {
    const role = document.querySelector('input[name="srole"]:checked');

    if (role && role.value === "student") {
      const email = document.getElementById("sEmail").value.trim();
      const wa = document.getElementById("sWa").value.trim();
      const err = document.getElementById("signErr");
      let msg = "";

      if (!email) {
        msg = "Email is required.";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        msg = "Enter a valid email address.";
      } else if (GMAIL_ONLY && !/@gmail\.com$/i.test(email)) {
        msg = "Please use a Gmail address (name@gmail.com).";
      } else if (!wa) {
        msg = "WhatsApp number is required.";
      } else if (!/^[6-9]\d{9}$/.test(wa)) {
        msg = "Enter a valid 10-digit WhatsApp number.";
      }

      if (msg) {
        err.textContent = msg;
        return;
      }
    }

    return original.apply(this, arguments);
  };
})();
