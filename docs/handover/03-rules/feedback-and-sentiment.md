# Feedback and sentiment

Customers rate completed visits. Sentiment labels (positive, neutral, negative) and topics are an OPTIONAL later addition.

| Part | Tag | Reason |
| --- | --- | --- |
| Rating, comment, anonymity, one per visit | KEEP | Core of the feature |
| Feedback pop-up with Later | OPTIONAL | A reminder only; customers can always open the form themselves |
| Label from rules | OPTIONAL | Star ratings already rank reviews. If wanted, a short word list is free and predictable |
| Topics | OPTIONAL | Useful only with many reviews |
| AI labelling (Gemini) | OPTIONAL | Needs a key and sends comments outside |
| Manual label review | OPTIONAL | Only if the owner will use it |
| Evaluation and training tooling | OPTIONAL | Needed only to change the labelling method |

Where to look: `08-reference-source/config/sentiment.php`, `08-reference-source/app/Services/SentimentClassifier.php`, `08-reference-source/app/Services/HybridSentimentClassifier.php`.

## What the first version stores

Per review: the **rating**, the **comment** and the **anonymous** choice, plus the links to the customer, appointment and service and the time submitted. `sentiment_label` and `sentiment_source` stay **empty**. No label is worked out or shown, so leave out label filters, counts and columns. Everything from "Labelling by rules" down applies only if labels are added later.

## Submitting

| Rule | Detail |
| --- | --- |
| Who | The customer of the appointment, signed in |
| Which visits | Status `completed` |
| How many | One per appointment |
| Time limit | None |
| Edit or delete | Not possible |
| Rating | Required, whole number 1 to 5. Stars start empty; must work with keyboard and screen reader |
| Comment | Optional, up to 5,000 characters |
| Submit anonymously | Optional checkbox, off by default |

Messages: "Feedback is available only for completed appointments.", "Feedback was already submitted for this appointment.", success "Feedback submitted."

## Anonymity

- The review stays linked to the customer in storage, to enforce one per visit.
- **No staff screen or export shows the name**: every role sees "Anonymous customer", including admins and super admin. The customer sees their own review marked Anonymous.
- Searching by customer name must not find anonymous reviews, and sorting by customer must not reveal them.
- Anonymous reviews are left out of a customer's profile and review counts.
- The appointment page shows only "Anonymous feedback submitted", with no link to the review.
- Therapists still read the comment and rating of anonymous reviews for their own visits.
- Limit: with few visits a day, staff may guess the author from the date and service. Do not promise more than "your name is hidden".

## Who sees what

| Role | Access |
| --- | --- |
| Customer | Own reviews, with search (label filter only if labels are built) |
| Therapist | Reviews of their own appointments only |
| Admin, super admin | All reviews, filters (service, dates, search), counts per service. Label and topic filters and counts only if built |
| Receptionist | None |

## The pop-up

- Opens on any customer page when a completed visit has no review.
- Not on the feedback pages or the booking page, and not while another form dialog is showing errors.
- The most recently completed visit is preselected.
- **Later** hides it for the rest of that signed-in session. Closing it without Later lets it return on the next page.
- Title "How was your visit?"

## Labelling by rules

Inputs: rating and comment.

1. Rating label: 4 or 5 is positive, 3 is neutral, 1 or 2 is negative.
2. Lowercase the comment and split into words. Punctuation and these words are **boundaries**: and, but, however, although, though, yet, at, pero, ngunit, subalit, bagaman, kahit, kaso.
3. Count matches, longest phrase first, then single words. Positive is +1, negative is -1. Whole words only; no word stems.
4. A match is flipped if a negation word appears among the 4 words before it, without crossing a boundary. Two negations cancel. Negations include not, no, never, hardly, isn't, wasn't, didn't, don't, hindi, di, wala, walang.
5. Decide the label:

| Condition, checked in order | Label |
| --- | --- |
| No word or phrase matched | Rating label |
| Total below 0 | Negative |
| Rating label is negative | Negative |
| Total above 0 | Positive |
| Otherwise (total 0) | Neutral |

The full English and Tagalog word lists and phrases are in `08-reference-source/config/sentiment.php`. Copy them as data. Examples: good, clean, relaxing, sulit, mabait, malinis (positive); bad, rude, dirty, masakit, matagal, sayang (negative); "worth it", "walang reklamo" (positive phrases); "not worth it", "hindi na babalik" (negative phrases).

If built, store `sentiment_label` and `sentiment_source`. Score (+1, 0, -1), rule version and counts are needed only to audit or compare methods.

### Topics (OPTIONAL)

Six topics, each with positive and negative words: Care quality, Therapist service, Cleanliness and ambience, Scheduling and wait time, Value and pricing, Pain and comfort. A review can carry several topics, each positive or negative. The same negation rule applies ("walang sakit" counts as positive).

## Labelling with Gemini (OPTIONAL)

The project notes say the live app runs Google Gemini on its free tier, with the rules as backup. The code's own default is rules as the deciding method. Confirm which is on before assuming.

| Item | Rule |
| --- | --- |
| Sent | Star rating and the redacted comment, first 1,000 characters |
| Redacted | Email addresses, web links, booking and transaction numbers (APT…, TRX…), Philippine mobile numbers written without spaces |
| Not redacted | **Names and anything else the customer wrote** |
| Skipped | Empty comment, or no key configured |
| Request | Temperature 0; answer must be a label plus confidence from 0 to 1 |
| Wait | 5 seconds at most |
| Used when | The model is set to decide and confidence is at least 0.80 |
| Otherwise | The rules label stands. Errors, timeouts and rate limits never block submission |
| Score | Plus or minus the confidence; 0 for neutral |

The instruction given to the model: judge the whole visit; comments are English, Tagalog or Taglish; the clause after "but" or "pero" usually decides; read negation by meaning; sarcasm is negative; a clear opinion beats the stars; use the stars only when the comment has no opinion. Both the rules result and the model result are kept.

Before using it: tell customers in the privacy notice, and check Google's current terms and free limits. A free tier may let the provider keep and read the text. **ASK CLIENT.** Keep the key on the server only, and never log comment text.

## Manual review (OPTIONAL)

On a review, an admin sets a label, a language (English, Tagalog, Taglish, mixed), up to 6 topics and notes up to 2,000 characters. This label then replaces the automatic one and is marked reviewed. Quirk: topics set this way are negative for a negative label and positive otherwise, including neutral. There is no review queue.

## Evaluation tooling (OPTIONAL)

The current project also has tools to export redacted comments, rerun labels on old reviews, compare methods on a labelled test set, and a small locally trained model. **For a new build: use the rules only.** Add none of these unless the labels prove wrong in daily use. If old reviews are relabelled, do not overwrite manually reviewed ones (the current relabel command would).

## Test cases

| Given | When | Then |
| --- | --- | --- |
| First version, rating 5 and a comment, not anonymous | Submitted | Rating, comment and anonymous = false stored; label and source empty |

The label cases apply only if labelling is built.

| Rating | Comment | Expected label | Why |
| --- | --- | --- | --- |
| 5 | (empty) | positive | No match, rating decides |
| 3 | (empty) | neutral | Rating decides |
| 4 | "okay lang" | positive | No match, rating decides |
| 5 | "Masakit ang likod ko pero sulit" | neutral | -1 and +1, total 0 |
| 5 | "Hindi masakit, sobrang relaxing" | positive | Negated negative +1, then +1 |
| 5 | "Not worth it" | negative | Negative phrase |
| 2 | "Great staff" | negative | Low rating beats positive words |
| 3 | "The staff were friendly" | positive | Positive word beats neutral rating |
| 4 | "The room was not clean" | negative | Negated positive |
| 5 | "Walang reklamo" | positive | Positive phrase |

| Given | When | Then |
| --- | --- | --- |
| Appointment still `confirmed` | Customer submits | Rejected |
| Visit already reviewed | Submits again | Rejected |
| Anonymous review | Admin searches that customer's name | Review not found by name |
| Pop-up shown | Customer chooses Later, opens another page | No pop-up this session |
| Comment "call 09171234567, ana@example.com" sent to AI | Redaction | "call [phone], [email]" |
| AI returns confidence 0.70 | Label chosen | Rules label |
