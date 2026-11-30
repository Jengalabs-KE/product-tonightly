import { describe, expect, it } from "vitest";
import { findEmails, findPhoneNumbers, hasPhoneNumber, mentionsIncentive, nearDuplicate, offersForChangedReview } from "../src/text";

describe("phone numbers (hidden until checked)", () => {
  it.each([
    "call me on 0712345678",
    "0712 345 678 is the manager",
    "0712-345-678",
    "(0712) 345678",
    "+254 712 345 678",
    "+254712345678",
    "254712345678",
    "0110 123 456",
    "landline 020 2345678",
    "WhatsApp 712 345 678",
    "+44 20 7946 0958",
    "ring 0712345678 7 30pm",
    "table 2 0712 345 678",
    "0 7 1 2 3 4 5 6 7 8",
    "07l2345678",
    "o712345678",
    "call O7I2 345 678",
  ])("finds a number in %j", (text) => {
    expect(hasPhoneNumber(text)).toBe(true);
  });

  it.each([
    "KSh 1,500 for two",
    "Bill came to 12,450 shillings",
    "Open 10-11pm, came back in 2023",
    "Rated 4.5 out of 5",
    "Dates 12/05/2026 to 14/05/2026",
    "Table for 12, 7:30pm",
    "1 2 3 4 5 6 7 8 9 0 stars",
    "Order number 123456",
    "Plot 4521 off Ngong Road",
    "Lol, 10 out of 10 would go again",
    "Open 10am to 11pm, closed on Mondays",
    "",
  ])("does not flag %j", (text) => {
    expect(findPhoneNumbers(text)).toEqual([]);
  });

  it("returns the number as written", () => {
    expect(findPhoneNumbers("ask for Joy, 0722 000 111, she knows")).toEqual(["0722 000 111"]);
  });

  it("finds email addresses", () => {
    expect(findEmails("write to someone@example.com now")).toEqual(["someone@example.com"]);
    expect(findEmails("no address here")).toEqual([]);
  });
});

describe("offers and incentives", () => {
  it("catches a reply that offers something for a changed review", () => {
    expect(offersForChangedReview("We'll give you a free dessert if you update your review to 5 stars.")).toBe(true);
    expect(offersForChangedReview("Remove this review and get 20% off your next visit")).toBe(true);
  });

  it("allows an apology and an invitation to talk", () => {
    expect(offersForChangedReview("Sorry about the wait. Please message us so we can sort it out.")).toBe(false);
    expect(offersForChangedReview("Thanks for the review! Our happy hour has free chips on Fridays.")).toBe(false);
  });

  it("flags a Take that mentions a reward for reviewing", () => {
    expect(mentionsIncentive("They gave us free shots in exchange for a review.")).toBe(true);
    expect(mentionsIncentive("The waiter asked everyone to leave 5 stars for a free drink")).toBe(true);
    expect(mentionsIncentive("Free parking and great food.")).toBe(false);
  });
});

describe("near copies", () => {
  const a = "The nyama choma was tender and the kachumbari fresh, service quick and friendly, will come back with friends";
  it("matches a light edit of the same text", () => {
    expect(nearDuplicate(a, a.replace("will come back", "we will come back"))).toBe(true);
    expect(nearDuplicate(a.toUpperCase(), a)).toBe(true);
  });
  it("does not match different text or short text", () => {
    expect(nearDuplicate(a, "Loud music, slow service and the chips were cold, would not go back on a Friday night")).toBe(false);
    expect(nearDuplicate("Great food great service", "Great food great service")).toBe(false);
  });
});
