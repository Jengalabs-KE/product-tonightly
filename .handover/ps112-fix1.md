Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: A non-200 other than 429/5xx, and a 200 that is not a chat completion, is now a host error, not an answer. The next host is tried; if none answers, the place gets the retried reason `host_error` (status in `detail`), and `answered_ids` treats it like `no_answer`.
Host errors count toward the existing three-in-a-row stop. 429/5xx behaviour and `bad_json` for real non-JSON answers are unchanged. README updated.
Files changed: services/discovery/src/discovery/category_batch.py, services/discovery/README.md, services/discovery/tests/test_category_batch.py, .handover/ps112-fix1.md
Wiring files touched: none
Tests run and result: `cd services/discovery && uv run pytest tests/test_category_batch.py tests/test_night_batch.py tests/test_night_batch_env.py`: pass, "166 passed in 2.76s" (run on Python 3.13 in the sandbox, not 3.12)
Self-check against the brief:
- 400/401/402/403/404 leave no final answer, rerun resends: test_a_host_error_status_is_not_a_final_answer_and_is_sent_again (5 cases).
- 200 not a chat completion: test_a_reply_that_is_not_a_chat_completion_is_a_host_error_and_is_sent_again.
- Our server 404 plus working spare: test_a_host_error_from_our_server_tries_the_spare_and_writes_its_answer.
- Server down plus 401 spare: test_our_server_down_and_a_401_spare_key_writes_nothing_final (answered_ids is empty).
- 404 for 20 places: test_a_server_answering_404_stops_the_run_after_three_places (3 calls).
- Real completion not JSON stays bad_json: test_a_real_completion_that_is_not_json_is_still_a_final_bad_json.
- No key in output or logs: asserted in the 401 test (record, log lines, stdout). Only the host name and HTTP status are logged.
Known limits: A 3xx status is also a host error. A completion with non-string content stays a final `bad_json`. The old test for a non-chat-completion 200 was replaced by the new `host_error` test. Minor findings 2-12 were left alone as asked.
What is left or risky: nothing. Anything reading the output file for `reason` should know the new value `host_error` (`detail` is a new optional field).

## Founder said
nothing
