/* global http, json, output, API, DEV, STAMP, STEP, KEYCODE, PLAN_ID */
// Maestro runScript (GraalJS): two more members on their own "phones", through the API.
// Inputs (env): API (e.g. http://127.0.0.1:5185), KEYCODE, STEP ("join" | "vote"), STAMP (5 digits).
// The mock SMS code comes from the preview server's dev route (DEV, e.g. http://127.0.0.1:5182).
function call(method, path, body, token) {
  var headers = { "content-type": "application/json" };
  if (token) headers.authorization = "Bearer " + token;
  var r = method === "GET" ? http.get(API + path, { headers: headers }) : http.request(API + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(method + " " + path + " " + r.status + " " + r.body);
  return r.body ? json(r.body) : {};
}
function signIn(phone, name) {
  call("POST", "/auth/otp/start", { phone: phone });
  var code = json(http.get(DEV + "/__dev/last-code?phone=" + encodeURIComponent(phone)).body).code;
  var s = call("POST", "/auth/otp/verify", { phone: phone, code: code });
  call("PATCH", "/me", { firstName: name }, s.accessToken);
  return s.accessToken;
}
var w = signIn("+254000" + STAMP + "1", "Wanjiru");
var o = signIn("+254000" + STAMP + "2", "Otieno");
if (STEP === "join") {
  var j = call("POST", "/plans/join", { keycode: KEYCODE }, w);
  call("POST", "/plans/join", { keycode: KEYCODE }, o);
  call("PUT", "/plans/" + j.planId + "/availability", { answer: "works" }, w);
  call("PUT", "/plans/" + j.planId + "/availability", { answer: "works" }, o);
  var places = call("GET", "/places?q=Kitchen&limit=2").places;
  call("POST", "/plans/" + j.planId + "/pitches", { placeId: places[0].id }, w);
  call("POST", "/plans/" + j.planId + "/pitches", { placeId: places[1].id }, o);
  output.planId = j.planId;
} else {
  var pitches = call("GET", "/plans/" + PLAN_ID + "/pitches", null, w).pitches;
  for (var i = 0; i < pitches.length; i++) {
    call("PUT", "/plans/" + PLAN_ID + "/pitches/" + pitches[i].id + "/vote", { value: i === 0 ? "in" : "maybe" }, w);
    call("PUT", "/plans/" + PLAN_ID + "/pitches/" + pitches[i].id + "/vote", { value: i === 0 ? "in" : "pass" }, o);
  }
}
