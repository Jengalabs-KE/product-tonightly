// Maestro script: read the last sign-in code the fake SMS provider sent to PHONE.
// API_URL defaults to the local API preview port.
var base = typeof API_URL !== "undefined" ? API_URL : "http://localhost:5182";
var res = http.get(base + "/__test/sms/last-code?phone=" + encodeURIComponent(PHONE));
output.code = json(res.body).code;
