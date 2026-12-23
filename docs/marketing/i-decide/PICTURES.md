# "I decide": three picture posts

23 Dec 2026. **Drafts. Nothing is posted. All three wait for the feature** (see `README.md`).

**The pictures are not made yet.** The builder needs a browser, and this was a reading and writing task. This page and `posts.json` hold everything it needs: the words, the ground, what each panel shows and the alternative text.

Each is a drawing of the web screen in its own words, like the twelve posts we have. Two sizes: post (1080 x 1350) and story (1080 x 1920). Type, colours and logo come from `brand/social/`. The link is always covered. Places keep "(demo)" in the name.

**Where:** Instagram feed, WhatsApp Status.

## ID-P1. The question in the chat

- **When:** Week 2, Wednesday, 12:30. Replaces P5.
- **Waits for the feature.**
- **Screen that proves it:** the preview picture, and the friend's page.
- **Headline:** "Ask once. Yes, no, or a better idea." White words on Plansy blue.
- **Panel `askPreview`:** a plain chat bubble. In it, the preview picture as Plansy draws it: night dinner scene, "Amani is asking", "Who wants to go to The Tin Giraffe (demo) at 7pm?", "Fri 15 Jan". Under the bubble: "Yes", "No", and "Suggest something else" as a quiet link.

**Caption:**
> Nani anakuja? Ask the group about one place. Friends open the link and say yes, no, or suggest something. No app needed for your friends. ☐ language check

## ID-P2. You decide

- **When:** Week 3, Wednesday, 12:30. Replaces P8.
- **Waits for the feature.**
- **Screen that proves it:** the plan page the organiser sees.
- **Headline:** "No vote. You decide." Dark words on the light ground.
- **Panel `askAnswers`:** "3 are in". Amani (you) Yes, Wanjiru Yes, Brian Yes, Njeri No, Zawadi "No answer yet". Then "Suggestions": Zawadi, "Fri 15 Jan, 7:30pm", with "Use this". A full button at the bottom: "It's on".

The count is Amani, Wanjiru and Brian: the person asking counts as one.

**Caption:**
> Not every plan needs a vote. Ask about one place, see who can come, take a friend's idea if you like it. You decide.

## ID-P3. Tell the group

- **When:** Week 4, Saturday, 11:00. Joins the month.
- **Waits for the feature.**
- **Screen that proves it:** the "Tell your group" sheet, which opens after "It's on".
- **Headline:** "It's on. Now tell the group." White words on the dark ground.
- **Panel `askUpdate`:** the sheet's title, "Tell your group". The message: "It's on: The Tin Giraffe (demo), Fri 15 Jan, 7:30pm. 4 are in." and a covered link. The line "Nothing is sent until you send it yourself. You pick the chat." The button "Open WhatsApp".

Do not draw the message inside a chat on this card. It has not been sent yet.

**Caption:**
> Say it's on, and the update for the group is written. Plansy does not post in your chat. You pick the chat and send it.

## Before they are used

1. Add the three panels to `brand/social/src/panels.mjs` and the posts to the builder's list.
2. Build them. The builder stops on words that are cut off or too small.
3. Look at each picture at phone size.
4. Compare each panel with the real screen.
