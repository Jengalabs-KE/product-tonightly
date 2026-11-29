// Prints every template as the JSON body for Meta's "create message template" API
// (POST /{WABA_ID}/message_templates), for the founder to submit once the account exists.
import { TEMPLATES, templateSubmission } from '../src/templates/catalogue.js';

for (const t of Object.values(TEMPLATES)) {
  process.stdout.write(JSON.stringify(templateSubmission(t)) + '\n');
}
